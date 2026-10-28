import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applications,
  courses,
  guardianships,
  users,
} from "@/server/db/schema";
import { clearAttemptsWithPrefix } from "@/server/security/rate-limit";
import { ApplicationService } from "@/server/services/application.service";
import { AuthService } from "@/server/services/auth.service";
import { GuardianshipService } from "@/server/services/guardianship.service";
import { MessagingService } from "@/server/services/messaging.service";

/**
 * A parent links to a student's account; the student decides (D-0023).
 *
 * Run through real sessions (`actorFromToken`), because the question is
 * what each person can actually do before and after each step, and the
 * actor is rebuilt from the database on every request.
 */

const auth = new AuthService();
const links = new GuardianshipService();
const applicationsService = new ApplicationService();
const messaging = new MessagingService();

const created: string[] = [];
const tokens: Record<"parent" | "student" | "stranger", string> = {
  parent: "",
  student: "",
  stranger: "",
};
let studentEmail: string;
let studentUserId: string;
let courseId: string;
let studentApplicationId: string;
let parentStartedApplicationId: string;

async function account(
  role: "parent" | "student",
  first: string,
): Promise<{ token: string; userId: string; email: string }> {
  const email = `guardian-${first.toLowerCase()}-${randomUUID()}@example.test`;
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

const as = (who: keyof typeof tokens): Promise<Actor> =>
  auth.actorFromToken(tokens[who], "cookie");

beforeAll(async () => {
  const parent = await account("parent", "Mona");
  const student = await account("student", "Layla");
  const stranger = await account("parent", "Stranger");
  tokens.parent = parent.token;
  tokens.student = student.token;
  tokens.stranger = stranger.token;
  studentEmail = student.email;
  studentUserId = student.userId;

  [{ id: courseId }] = await db()
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.status, "published"))
    .limit(1);
  studentApplicationId = (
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
  await db()
    .delete(guardianships)
    .where(inArray(guardianships.guardianUserId, created));
  await db().delete(users).where(inArray(users.id, created));
  for (const id of created)
    await clearAttemptsWithPrefix(`guardian-request:${id}`);
});

describe("asking for a link", () => {
  it("answers the same whether or not the student exists", async () => {
    // No error either way, so the form cannot reveal who has an account.
    await expect(
      links.request(await as("parent"), {
        studentEmail: `nobody-${randomUUID()}@example.test`,
      }),
    ).resolves.toBeUndefined();
    expect(await links.listForActor(await as("parent"))).toEqual([]);
  });

  it("creates a pending request the student can see, but grants nothing", async () => {
    await links.request(await as("parent"), {
      studentEmail: studentEmail.toUpperCase(),
    });

    // The parent sees nothing until the student accepts: exactly what they
    // see after asking for an email with no student behind it. A pending
    // row here told them the email was a student's, and gave its account id
    // (found in review).
    expect(await links.listForActor(await as("parent"))).toEqual([]);

    const studentView = await links.listForActor(await as("student"));
    expect(studentView[0]).toMatchObject({
      status: "pending",
      viewerIs: "student",
      otherParty: { name: "Mona Test" },
    });

    const parent = await as("parent");
    expect(parent.kind === "user" && parent.guardedStudentIds).toEqual([]);
    await expect(
      applicationsService.getById(parent, studentApplicationId),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("is only for parent accounts", async () => {
    await expect(
      links.request(await as("student"), { studentEmail }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("deciding", () => {
  it("lets only the student accept, and never a stranger", async () => {
    const [request] = await links.listForActor(await as("student"));
    await expect(
      links.act(await as("parent"), request.id, { action: "accept" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      links.act(await as("stranger"), request.id, { action: "revoke" }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("gives the parent the student's applications once accepted", async () => {
    const [request] = await links.listForActor(await as("student"));
    const accepted = await links.act(await as("student"), request.id, {
      action: "accept",
    });
    expect(accepted.status).toBe("active");
    expect(accepted.verifiedAt).not.toBeNull();

    const parent = await as("parent");
    expect(parent.kind === "user" && parent.guardedStudentIds).toEqual([
      studentUserId,
    ]);
    await expect(
      applicationsService.getById(parent, studentApplicationId),
    ).resolves.toBeDefined();
    expect(
      (await applicationsService.listForActor(parent)).map((a) => a.id),
    ).toContain(studentApplicationId);

    // And now the parent learns the student's name.
    const [link] = await links.listForActor(parent);
    expect(link.otherParty.name).toBe("Layla Test");
    expect(link.otherParty.userId).toBe(studentUserId);

    // Asking again cannot change an active link's relationship behind the
    // student's back (found in review).
    await links.request(parent, {
      studentEmail,
      relationship: "other_relative",
    });
    const [unchanged] = await links.listForActor(parent);
    expect(unchanged.relationship).toBe("parent");
    expect(unchanged.status).toBe("active");
  });

  it("lets the parent apply for the child, who owns the application", async () => {
    const application = await applicationsService.create(await as("parent"), {
      courseId,
      durationWeeks: 4,
      studentUserId,
    });
    parentStartedApplicationId = application.id;
    const [row] = await db()
      .select({
        studentUserId: applications.studentUserId,
        parentUserId: applications.parentUserId,
      })
      .from(applications)
      .where(eq(applications.id, application.id));
    expect(row.studentUserId).toBe(studentUserId);
    expect(row.parentUserId).not.toBeNull();

    // The child sees it among their own applications.
    expect(
      (await applicationsService.listForActor(await as("student"))).map(
        (a) => a.id,
      ),
    ).toContain(application.id);
  });

  it("refuses an application for a child the parent is not linked to", async () => {
    await expect(
      applicationsService.create(await as("stranger"), {
        courseId,
        durationWeeks: 4,
        studentUserId,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("takes access away on the next request once either side revokes", async () => {
    const [link] = await links.listForActor(await as("student"));
    // The parent's request started before the revoke landed: its actor
    // still lists the child. The create must check the link again inside
    // its own transaction (found in review).
    const staleParent = await as("parent");
    await links.act(await as("student"), link.id, { action: "revoke" });
    await expect(
      applicationsService.create(staleParent, {
        courseId,
        durationWeeks: 4,
        studentUserId,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });

    await expect(
      applicationsService.getById(await as("parent"), studentApplicationId),
    ).rejects.toMatchObject({ code: "not_found" });

    // Including the application the parent started for the child: the
    // parent is still recorded on it, and that must not keep them in.
    const parent = await as("parent");
    await expect(
      applicationsService.getById(parent, parentStartedApplicationId),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      messaging.send(parent, parentStartedApplicationId, { body: "Hello" }),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      applicationsService.transition(
        parent,
        parentStartedApplicationId,
        "submitted",
      ),
    ).rejects.toMatchObject({ code: "not_found" });

    // Asking again straight away is ignored: a student who said no, or
    // ended the link, is not asked again for a week (found in review).
    await links.request(await as("parent"), { studentEmail });
    expect((await links.listForActor(await as("student")))[0].status).toBe(
      "revoked",
    );
    // And the parent, whose link is gone, sees nothing at all.
    expect(await links.listForActor(await as("parent"))).toEqual([]);

    // After the week, a new request starts again as pending.
    await db()
      .update(guardianships)
      .set({ updatedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) })
      .where(eq(guardianships.studentUserId, studentUserId));
    await links.request(await as("parent"), { studentEmail });
    const [again] = await links.listForActor(await as("student"));
    expect(again.status).toBe("pending");
    expect(again.verifiedAt).toBeNull();
  });

  it("answers a parent's own revoke with the link, not an empty body", async () => {
    // The sender's list hides non-active links, and the act response was
    // read from that list, so a parent removing a link got 200 {} (found
    // in review). A native client decoding `data` would fail.
    const [pending] = await links.listForActor(await as("student"));
    await links.act(await as("student"), pending.id, { action: "accept" });

    const removed = await links.act(await as("parent"), pending.id, {
      action: "revoke",
    });
    expect(removed).toMatchObject({
      id: pending.id,
      status: "revoked",
      viewerIs: "guardian",
      otherParty: { userId: null, name: null },
    });
  });
});
