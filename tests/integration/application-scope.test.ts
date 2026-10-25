import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { canAccessApplication } from "@/server/auth/application-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  agentLinks,
  agentProfiles,
  applications,
  courses,
  guardianships,
  schoolMemberships,
  users,
} from "@/server/db/schema";
import { clearAttemptsWithPrefix } from "@/server/security/rate-limit";
import { AgentLinksService } from "@/server/services/agent-links.service";
import { ApplicationService } from "@/server/services/application.service";
import { AuthService } from "@/server/services/auth.service";
import { GuardianshipService } from "@/server/services/guardianship.service";
import { MessagingService } from "@/server/services/messaging.service";

/**
 * `visibleApplicationsScope` (SQL) against `canAccessApplication` (TypeScript).
 *
 * They are two encodings of one rule, and nothing but this test ties them
 * together. For every kind of person who can reach an application, built the
 * way a request builds them (a real session, then `actorFromToken`), at each
 * step of a lifecycle:
 *
 * - the applications `listForActor` returns are exactly the rows of the WHOLE
 *   table that `canAccessApplication(actor, row, "read")` allows; and
 * - `hasUnread` is true exactly when `unreadCounts` over every application id
 *   in the table is non-empty.
 *
 * The cases that once went wrong are here on purpose: a parent still recorded
 * on an application after their guardianship was revoked, an agent after the
 * student revoked the link, and school staff whose membership is pending or
 * rejected.
 *
 * (An administrator is left out on purpose: admin bypasses the predicate but
 * has no scope of its own, which `messaging.test.ts` covers.)
 */

const auth = new AuthService();
const applicationsService = new ApplicationService();
const guardianshipService = new GuardianshipService();
const agentLinksService = new AgentLinksService();
const messaging = new MessagingService();

const PASSWORD = "a long enough password";

const created: string[] = [];
const tokens = new Map<string, string>();
/** Agency actors, built directly: a paused agency has no session to resolve. */
const agentActors = new Map<string, Actor>();
const emails = new Map<string, string>();
const userIds = new Map<string, string>();

async function account(
  name: string,
  role: "student" | "parent" | "agent" | "school",
  schoolId?: string,
): Promise<string> {
  const email = `scope-${name}-${randomUUID()}@example.test`;
  if (role === "agent") {
    // Agency sign-up is closed (D-0052), so an agency account is made as a
    // row; this suite pins the dormant agent branch of the access rule.
    const userId = randomUUID();
    await db()
      .insert(users)
      .values({ id: userId, email, role: "agent", status: "active" });
    await db()
      .insert(agentProfiles)
      .values({ userId, fullName: `${name} Scope` });
    created.push(userId);
    agentActors.set(name, {
      kind: "user",
      userId,
      role: "agent",
      schoolIds: [],
      guardedStudentIds: [],
    });
    emails.set(name, email);
    userIds.set(name, userId);
    return userId;
  }
  const session = await auth.register({
    email,
    password: PASSWORD,
    role,
    firstName: name,
    lastName: "Scope",
    ...(schoolId ? { schoolId } : {}),
  });
  created.push(session.userId);
  tokens.set(name, session.token);
  emails.set(name, email);
  userIds.set(name, session.userId);
  return session.userId;
}

/** A fresh actor, rebuilt from the database as a request would. */
const as = async (name: string): Promise<Actor> =>
  agentActors.get(name) ?? auth.actorFromToken(tokens.get(name), "cookie");

const id = (name: string) => userIds.get(name)!;

/** Link `guardian` to `student`, accepted by the student. */
async function linkGuardian(guardian: string, student: string) {
  await guardianshipService.request(await as(guardian), {
    studentEmail: emails.get(student),
  });
  const [request] = (await guardianshipService.listForActor(await as(student)))
    .filter((link) => link.otherParty.name?.startsWith(guardian))
    .slice(-1);
  return request;
}

async function acceptGuardian(guardian: string, student: string) {
  const request = await linkGuardian(guardian, student);
  await guardianshipService.act(await as(student), request.id, {
    action: "accept",
  });
  return request.id;
}

async function linkAgent(agent: string, student: string, accept: boolean) {
  await agentLinksService.request(await as(agent), {
    studentEmail: emails.get(student),
  });
  const request = (await agentLinksService.listForActor(await as(student)))
    .filter((link) => link.otherParty.name?.startsWith(agent))
    .slice(-1)[0];
  if (accept) {
    await agentLinksService.act(await as(student), request.id, {
      action: "accept",
    });
  }
  return request.id;
}

/** Every actor whose view is compared. */
const PEOPLE = [
  "student",
  "stranger",
  "guardianActive",
  "guardianRevoked", // also actively guards `stranger`: keeps the parent branch
  "guardianRevokedAlone", // no guardianship left: the fall-through branch
  "guardianPending",
  "agentAssigned",
  "agentRevoked",
  "agentUnassigned",
  "staff",
  "colleague",
  "staffPending",
  "staffRejected",
  "otherSchoolStaff",
] as const;

let school1: string;
let school2: string;
let course1: string;
let course2: string;
const apps: Record<string, string> = {};

beforeAll(async () => {
  const rows = await db()
    .select({ id: courses.id, schoolId: courses.schoolId })
    .from(courses)
    .where(eq(courses.status, "published"));
  const first = rows[0];
  const second = rows.find((row) => row.schoolId !== first.schoolId)!;
  [school1, course1] = [first.schoolId, first.id];
  [school2, course2] = [second.schoolId, second.id];

  await account("student", "student");
  await account("stranger", "student");
  for (const name of [
    "guardianActive",
    "guardianRevoked",
    "guardianRevokedAlone",
    "guardianPending",
  ]) {
    await account(name, "parent");
  }
  for (const name of ["agentAssigned", "agentRevoked", "agentUnassigned"]) {
    await account(name, "agent");
  }
  for (const name of ["staff", "colleague", "staffPending", "staffRejected"]) {
    await account(name, "school", school1);
  }
  await account("otherSchoolStaff", "school", school2);

  // Registration records a PENDING claim. Approve, reject, or leave it.
  const setMembership = (name: string, status: "active" | "rejected") =>
    db()
      .update(schoolMemberships)
      .set({ status })
      .where(eq(schoolMemberships.userId, id(name)));
  for (const name of ["staff", "colleague", "otherSchoolStaff"]) {
    await setMembership(name, "active");
  }
  await setMembership("staffRejected", "rejected");

  // The student's own applications: one sent, one never sent.
  apps.submitted = (
    await applicationsService.create(await as("student"), {
      courseId: course1,
      durationWeeks: 4,
    })
  ).id;
  await applicationsService.transition(
    await as("student"),
    apps.submitted,
    "submitted",
  );
  apps.draft = (
    await applicationsService.create(await as("student"), {
      courseId: course1,
      durationWeeks: 4,
    })
  ).id;
  // Somebody else's, at the other school.
  apps.strangers = (
    await applicationsService.create(await as("stranger"), {
      courseId: course2,
      durationWeeks: 4,
    })
  ).id;
  await applicationsService.transition(
    await as("stranger"),
    apps.strangers,
    "submitted",
  );

  // Guardians: an active one, a pending one, and two who are active while
  // they start an application for the child and are revoked afterwards.
  await acceptGuardian("guardianActive", "student");
  await linkGuardian("guardianPending", "student");
  const revoke = async (guardian: string) => {
    const request = await linkGuardian(guardian, "student");
    await guardianshipService.act(await as("student"), request.id, {
      action: "accept",
    });
    return request.id;
  };
  const revokedLink = await revoke("guardianRevoked");
  const revokedAloneLink = await revoke("guardianRevokedAlone");
  // guardianRevoked keeps a guardianship of someone else, so its actor takes
  // the parent branch of the scope after the revoke.
  await acceptGuardian("guardianRevoked", "stranger");

  apps.byRevokedGuardian = (
    await applicationsService.create(await as("guardianRevoked"), {
      courseId: course1,
      durationWeeks: 4,
      studentUserId: id("student"),
    })
  ).id;
  await applicationsService.transition(
    await as("guardianRevoked"),
    apps.byRevokedGuardian,
    "submitted",
  );
  apps.byRevokedAlone = (
    await applicationsService.create(await as("guardianRevokedAlone"), {
      courseId: course1,
      durationWeeks: 4,
      studentUserId: id("student"),
    })
  ).id;

  // Agents: one assigned and still linked, one assigned and then revoked by
  // the student, one linked with nothing assigned.
  await linkAgent("agentAssigned", "student", true);
  const revokedAgentLink = await linkAgent("agentRevoked", "student", true);
  await linkAgent("agentUnassigned", "student", true);
  apps.byAgent = (
    await applicationsService.create(await as("agentAssigned"), {
      courseId: course1,
      durationWeeks: 4,
      studentUserId: id("student"),
    })
  ).id;
  await applicationsService.transition(
    await as("agentAssigned"),
    apps.byAgent,
    "submitted",
  );
  apps.byRevokedAgent = (
    await applicationsService.create(await as("agentRevoked"), {
      courseId: course1,
      durationWeeks: 4,
      studentUserId: id("student"),
    })
  ).id;
  await applicationsService.transition(
    await as("agentRevoked"),
    apps.byRevokedAgent,
    "submitted",
  );

  // The two revokes land after everything they touched exists.
  await guardianshipService.act(await as("student"), revokedLink, {
    action: "revoke",
  });
  await guardianshipService.act(await as("student"), revokedAloneLink, {
    action: "revoke",
  });
  await agentLinksService.act(await as("student"), revokedAgentLink, {
    action: "revoke",
  });
});

afterAll(async () => {
  // Applications cascade to their threads and messages; they go before the
  // users they reference.
  await db()
    .delete(applications)
    .where(inArray(applications.studentUserId, created));
  await db()
    .delete(guardianships)
    .where(inArray(guardianships.guardianUserId, created));
  await db().delete(agentLinks).where(inArray(agentLinks.agentUserId, created));
  await db()
    .delete(schoolMemberships)
    .where(inArray(schoolMemberships.userId, created));
  await db().delete(users).where(inArray(users.id, created));
  for (const userId of created) {
    for (const prefix of ["message", "guardian-request", "agent-request"]) {
      await clearAttemptsWithPrefix(`${prefix}:${userId}`);
    }
  }
});

/**
 * The two agreements, for every person, at this point in the lifecycle.
 * Returns each person's visible ids, so a case can also assert what the
 * comparison is not vacuous about.
 */
async function assertAgreement(): Promise<{
  visible: Record<string, Set<string>>;
  unread: Record<string, boolean>;
  /** Whether the unread ones include one of THIS test's applications. */
  mine: Record<string, boolean>;
}> {
  const table = await db()
    .select({
      id: applications.id,
      studentUserId: applications.studentUserId,
      parentUserId: applications.parentUserId,
      assignedAgentUserId: applications.assignedAgentUserId,
      schoolId: applications.schoolId,
      submittedAt: applications.submittedAt,
    })
    .from(applications);
  const allIds = table.map((row) => row.id);

  const visible: Record<string, Set<string>> = {};
  const unread: Record<string, boolean> = {};
  const mine: Record<string, boolean> = {};
  const ownIds = new Set(Object.values(apps));
  for (const name of PEOPLE) {
    const actor = await as(name);

    const listed = new Set(
      (await applicationsService.listForActor(actor)).map((a) => a.id),
    );
    const allowed = new Set(
      table
        .filter((row) => canAccessApplication(actor, row, "read"))
        .map((row) => row.id),
    );
    expect([...listed].sort(), `${name}: listForActor vs predicate`).toEqual(
      [...allowed].sort(),
    );
    visible[name] = listed;

    const counts = await messaging.unreadCounts(actor, allIds);
    const flag = await messaging.hasUnread(actor);
    expect(flag, `${name}: hasUnread vs unreadCounts`).toBe(counts.size > 0);
    unread[name] = flag;
    // A school's own view may also hold other runs' unread threads (the same
    // database serves the e2e suite), so its cases assert on this test's.
    mine[name] = [...counts.keys()].some((key) => ownIds.has(key));
  }
  return { visible, unread, mine };
}

describe("visibleApplicationsScope agrees with canAccessApplication", () => {
  it("before any message: who sees which application", async () => {
    const { visible } = await assertAgreement();

    // Not vacuous: the cases the rule exists for.
    expect(visible.student).toEqual(
      new Set([
        apps.submitted,
        apps.draft,
        apps.byRevokedGuardian,
        apps.byRevokedAlone,
        apps.byAgent,
        apps.byRevokedAgent,
      ]),
    );
    // The parent recorded on an application after a revoke sees nothing of
    // it, on either branch of the scope.
    expect(visible.guardianRevoked.has(apps.byRevokedGuardian)).toBe(false);
    expect(visible.guardianRevokedAlone.has(apps.byRevokedAlone)).toBe(false);
    // ...but the child they still guard is theirs to see.
    expect(visible.guardianRevoked).toEqual(new Set([apps.strangers]));
    expect(visible.guardianActive.has(apps.submitted)).toBe(true);
    expect(visible.guardianPending.size).toBe(0);
    // Agents: only what is assigned, and a revoke unassigns.
    expect(visible.agentAssigned).toEqual(new Set([apps.byAgent]));
    expect(visible.agentRevoked.size).toBe(0);
    expect(visible.agentUnassigned.size).toBe(0);
    // School: submitted only, own school only, active membership only.
    expect(visible.staff.has(apps.submitted)).toBe(true);
    expect(visible.staff.has(apps.draft)).toBe(false);
    expect(visible.staff.has(apps.strangers)).toBe(false);
    expect(visible.colleague).toEqual(visible.staff);
    expect(visible.staffPending.size).toBe(0);
    expect(visible.staffRejected.size).toBe(0);
    expect(visible.otherSchoolStaff).toEqual(new Set([apps.strangers]));
    expect(visible.stranger).toEqual(new Set([apps.strangers]));
  });

  it("after messages from the school, the applicant and the agent", async () => {
    const staff = await as("staff");
    for (const key of [
      "submitted",
      "byRevokedGuardian",
      "byAgent",
      "byRevokedAgent",
    ]) {
      await messaging.send(staff, apps[key], { body: `School on ${key}` });
    }
    // A draft thread: the applicant writes, the school cannot see it.
    await messaging.send(await as("student"), apps.draft, {
      body: "Draft question",
    });
    await messaging.send(await as("stranger"), apps.strangers, {
      body: "Stranger question",
    });

    const { unread, mine } = await assertAgreement();

    // Not vacuous. The school wrote on threads the student owns.
    expect(unread.student).toBe(true);
    expect(unread.guardianActive).toBe(true);
    expect(unread.agentAssigned).toBe(true);
    // Revoked people never learn that a thread exists, whoever wrote in it.
    expect(unread.guardianRevokedAlone).toBe(false);
    expect(unread.agentRevoked).toBe(false);
    expect(unread.agentUnassigned).toBe(false);
    expect(unread.guardianPending).toBe(false);
    // The stranger's question is the other school's business alone.
    expect(mine.otherSchoolStaff).toBe(true);
    expect(unread.staffPending).toBe(false);
    expect(unread.staffRejected).toBe(false);
    // The school's staff hear the applicant's message on the sent
    // application only after it is sent: the draft's question is invisible.
    expect(mine.staff).toBe(false);
  });

  it("after the applicant and the agent write back, and after reads", async () => {
    await messaging.send(await as("student"), apps.submitted, {
      body: "Thanks",
    });
    await messaging.send(await as("agentAssigned"), apps.byAgent, {
      body: "Agent here",
    });
    let { unread, mine } = await assertAgreement();
    expect(mine.staff).toBe(true);
    expect(mine.colleague).toBe(true);
    expect(unread.staffPending).toBe(false);

    // Reading is per person: the colleague reads, the other staff member
    // still has it to read.
    for (const key of ["submitted", "byAgent"]) {
      await messaging.markRead(await as("colleague"), apps[key]);
    }
    ({ unread, mine } = await assertAgreement());
    expect(mine.colleague).toBe(false);
    expect(mine.staff).toBe(true);

    for (const key of [
      "submitted",
      "byRevokedGuardian",
      "byAgent",
      "byRevokedAgent",
      "draft",
    ]) {
      await messaging.markRead(await as("student"), apps[key]);
    }
    ({ unread } = await assertAgreement());
    expect(unread.student).toBe(false);
  });

  it("after a draft is sent, a membership is withdrawn and a guardianship ends", async () => {
    // The draft is sent: the school now sees it, and the applicant's
    // question in it is new to the staff.
    await applicationsService.transition(
      await as("student"),
      apps.draft,
      "submitted",
    );
    let { visible, unread, mine } = await assertAgreement();
    expect(visible.staff.has(apps.draft)).toBe(true);
    expect(mine.staff).toBe(true);

    // An approved member is removed: their next request builds a smaller
    // actor, and both encodings follow it.
    await db()
      .update(schoolMemberships)
      .set({ status: "rejected" })
      .where(eq(schoolMemberships.userId, id("colleague")));
    ({ visible, unread, mine } = await assertAgreement());
    expect(visible.colleague.size).toBe(0);
    expect(unread.colleague).toBe(false);
    expect(mine.colleague).toBe(false);

    // The active guardian is revoked by the student.
    const links = await guardianshipService.listForActor(await as("student"));
    const active = links.find(
      (link) =>
        link.status === "active" &&
        link.otherParty.name?.startsWith("guardianActive"),
    )!;
    await guardianshipService.act(await as("student"), active.id, {
      action: "revoke",
    });
    ({ visible, unread } = await assertAgreement());
    expect(visible.guardianActive.size).toBe(0);
    expect(unread.guardianActive).toBe(false);
  });
});
