import { randomUUID } from "node:crypto";

import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  agentLinks,
  agentProfiles,
  applications,
  courses,
  users,
} from "@/server/db/schema";
import { clearAttemptsWithPrefix } from "@/server/security/rate-limit";
import { AgentLinksService } from "@/server/services/agent-links.service";
import { ApplicationService } from "@/server/services/application.service";
import { MessagingService } from "@/server/services/messaging.service";
import { AuthService } from "@/server/services/auth.service";

/**
 * An agent represents a student, with the student's consent (D-0026).
 *
 * Through real sessions, because the question is what each person can
 * actually do before and after each step.
 */

const auth = new AuthService();
const links = new AgentLinksService();
const applicationsService = new ApplicationService();
const messaging = new MessagingService();

const created: string[] = [];
const tokens: Record<"agent" | "student" | "otherAgent" | "parent", string> = {
  agent: "",
  student: "",
  otherAgent: "",
  parent: "",
};
let studentEmail: string;
let studentUserId: string;
let courseId: string;
let studentOwnApplicationId: string;
let agentApplicationId: string;

async function account(
  role: "agent" | "student" | "parent",
  first: string,
): Promise<{ token: string; userId: string; email: string }> {
  const email = `agentlink-${first.toLowerCase()}-${randomUUID()}@example.test`;
  if (role === "agent") {
    // Agency sign-up is closed (D-0052), so an agency account is made as a
    // row; this suite tests the dormant agent-link code, not how one signs up.
    const userId = randomUUID();
    await db()
      .insert(users)
      .values({ id: userId, email, role: "agent", status: "active" });
    await db()
      .insert(agentProfiles)
      .values({ userId, fullName: `${first} Test` });
    created.push(userId);
    const actor: Actor = {
      kind: "user",
      userId,
      role: "agent",
      schoolIds: [],
      guardedStudentIds: [],
    };
    agentActors.set(`agent:${userId}`, actor);
    return { token: `agent:${userId}`, userId, email };
  }
  const session = await auth.register({
    email,
    password: "a long enough password",
    role,
    firstName: first,
    lastName: "Test",
  });
  created.push(session.userId);
  return { token: session.token, userId: session.userId, email };
}

/** Agency actors, built directly: a paused agency has no session to resolve. */
const agentActors = new Map<string, Actor>();

const as = async (who: keyof typeof tokens): Promise<Actor> =>
  agentActors.get(tokens[who]) ?? auth.actorFromToken(tokens[who], "cookie");

beforeAll(async () => {
  const agent = await account("agent", "Omar");
  const student = await account("student", "Sara");
  const otherAgent = await account("agent", "Other");
  const parent = await account("parent", "Hind");
  tokens.agent = agent.token;
  tokens.student = student.token;
  tokens.otherAgent = otherAgent.token;
  tokens.parent = parent.token;
  studentEmail = student.email;
  studentUserId = student.userId;

  [{ id: courseId }] = await db()
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.status, "published"))
    .limit(1);
  studentOwnApplicationId = (
    await applicationsService.create(await as("student"), {
      courseId,
      durationWeeks: 4,
    })
  ).id;
});

afterAll(async () => {
  await db()
    .delete(applications)
    .where(inArray(applications.studentUserId, created));
  await db().delete(agentLinks).where(inArray(agentLinks.agentUserId, created));
  await db().delete(users).where(inArray(users.id, created));
  for (const id of created)
    await clearAttemptsWithPrefix(`agent-request:${id}`);
});

describe("asking to represent a student", () => {
  it("answers the same whether or not the student exists", async () => {
    await expect(
      links.request(await as("agent"), {
        studentEmail: `nobody-${randomUUID()}@example.test`,
      }),
    ).resolves.toBeUndefined();
    expect(await links.listForActor(await as("agent"))).toEqual([]);
  });

  it("is only for agent accounts", async () => {
    for (const who of ["student", "parent"] as const) {
      await expect(
        links.request(await as(who), { studentEmail }),
      ).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("creates a pending request the student can see, which grants nothing", async () => {
    await links.request(await as("agent"), {
      studentEmail: studentEmail.toUpperCase(),
    });

    // The agent sees nothing until the student accepts: the same as after
    // asking for an email with no student behind it (found in review).
    expect(await links.listForActor(await as("agent"))).toEqual([]);
    const [studentView] = await links.listForActor(await as("student"));
    expect(studentView).toMatchObject({
      status: "pending",
      viewerIs: "student",
      otherParty: { name: "Omar Test" },
    });

    await expect(
      applicationsService.create(await as("agent"), {
        courseId,
        durationWeeks: 4,
        studentUserId,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("deciding", () => {
  it("lets only the student accept, and hides the link from anyone else", async () => {
    const [request] = await links.listForActor(await as("student"));
    await expect(
      links.act(await as("agent"), request.id, { action: "accept" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      links.act(await as("otherAgent"), request.id, { action: "revoke" }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("lets the agent apply for the student once accepted", async () => {
    const [request] = await links.listForActor(await as("student"));
    const accepted = await links.act(await as("student"), request.id, {
      action: "accept",
    });
    expect(accepted.status).toBe("active");
    expect(accepted.verifiedAt).not.toBeNull();

    const application = await applicationsService.create(await as("agent"), {
      courseId,
      durationWeeks: 4,
      studentUserId,
    });
    agentApplicationId = application.id;

    const [row] = await db()
      .select({
        studentUserId: applications.studentUserId,
        assignedAgentUserId: applications.assignedAgentUserId,
        parentUserId: applications.parentUserId,
      })
      .from(applications)
      .where(eq(applications.id, application.id));
    const agent = await as("agent");
    expect(row).toEqual({
      studentUserId,
      assignedAgentUserId: agent.kind === "user" ? agent.userId : null,
      parentUserId: null,
    });

    // The student owns it and sees it.
    expect(
      (await applicationsService.listForActor(await as("student"))).map(
        (a) => a.id,
      ),
    ).toContain(application.id);
  });

  it("shows the agent only the applications it is assigned to", async () => {
    const agent = await as("agent");
    expect(
      (await applicationsService.listForActor(agent)).map((a) => a.id),
    ).toEqual([agentApplicationId]);
    // The student's own application stays the student's.
    await expect(
      applicationsService.getById(agent, studentOwnApplicationId),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      applicationsService.getById(agent, agentApplicationId),
    ).resolves.toBeDefined();

    // Another agent sees none of it.
    expect(
      await applicationsService.listForActor(await as("otherAgent")),
    ).toEqual([]);
  });

  it("signs the agent's messages with the agent's name", async () => {
    await messaging.send(await as("agent"), agentApplicationId, {
      body: "I have started this for you.",
    });
    const thread = await messaging.listForApplication(
      await as("student"),
      agentApplicationId,
    );
    expect(thread.at(-1)).toMatchObject({
      side: "applicant",
      senderName: "Omar Test",
    });
  });

  it("refuses an agent applying for itself or for a student it does not represent", async () => {
    const agent = await as("agent");
    await expect(
      applicationsService.create(agent, {
        courseId,
        durationWeeks: 4,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    // Naming itself as the student is refused too (found in review).
    await expect(
      applicationsService.create(agent, {
        courseId,
        durationWeeks: 4,
        studentUserId: agent.kind === "user" ? agent.userId : "",
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      applicationsService.create(await as("otherAgent"), {
        courseId,
        durationWeeks: 4,
        studentUserId,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("is stopped by the database too from being both agent and student", async () => {
    let thrown: unknown;
    try {
      await db().execute(
        sql`update applications set assigned_agent_user_id = student_user_id where id = ${agentApplicationId}`,
      );
    } catch (error) {
      thrown = error;
    }
    // Drizzle wraps the driver error; the constraint is on the cause chain.
    const names: string[] = [];
    for (let e: unknown = thrown; e; e = (e as { cause?: unknown }).cause) {
      const name = (e as { constraint_name?: string }).constraint_name;
      if (name) names.push(name);
    }
    expect(names).toContain("applications_agent_not_student");
  });

  it("ends the agent's access to every application once either side revokes", async () => {
    const [link] = await links.listForActor(await as("student"));
    await links.act(await as("student"), link.id, { action: "revoke" });

    const agent = await as("agent");
    await expect(
      applicationsService.getById(agent, agentApplicationId),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(await applicationsService.listForActor(agent)).toEqual([]);
    await expect(
      applicationsService.create(agent, {
        courseId,
        durationWeeks: 4,
        studentUserId,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });

    // The student keeps the application the agent started.
    await expect(
      applicationsService.getById(await as("student"), agentApplicationId),
    ).resolves.toBeDefined();

    // Asking again straight away is ignored for a week.
    await links.request(agent, { studentEmail });
    expect((await links.listForActor(await as("student")))[0].status).toBe(
      "revoked",
    );
    expect(await links.listForActor(agent)).toEqual([]);

    // After the week, a new request starts again as pending.
    await db()
      .update(agentLinks)
      .set({ updatedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) })
      .where(eq(agentLinks.studentUserId, studentUserId));
    await links.request(agent, { studentEmail });
    const [again] = await links.listForActor(await as("student"));
    expect(again.status).toBe("pending");
    expect(again.verifiedAt).toBeNull();
  });

  it("answers an agent's own revoke with the link, not an empty body", async () => {
    const [pending] = await links.listForActor(await as("student"));
    await links.act(await as("student"), pending.id, { action: "accept" });

    const removed = await links.act(await as("agent"), pending.id, {
      action: "revoke",
    });
    expect(removed).toMatchObject({
      id: pending.id,
      status: "revoked",
      viewerIs: "agent",
      otherParty: { userId: null, name: null },
    });
  });
});
