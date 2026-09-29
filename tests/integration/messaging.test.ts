import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { anonymousActor, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applications,
  conversationParticipants,
  conversations,
  courses,
  schools,
  studentProfiles,
  users,
} from "@/server/db/schema";
import {
  clearAttemptsWithPrefix,
  MESSAGE_LIMIT,
} from "@/server/security/rate-limit";
import { ApplicationService } from "@/server/services/application.service";
import {
  MESSAGE_MAX_LENGTH,
  MessagingService,
} from "@/server/services/messaging.service";

/**
 * The applicant ↔ school thread on an application.
 *
 * A message can carry anything a family types, so most of these tests are
 * the negative cases: the student next door, the other school, the guardian
 * whose link is still pending. Each must get "not found", never a thread.
 */

const applicationsService = new ApplicationService();
const messaging = new MessagingService();

const ids = {
  owner: randomUUID(),
  stranger: randomUUID(),
  guardian: randomUUID(),
  pendingGuardian: randomUUID(),
  schoolAdmin: randomUUID(),
  otherSchoolAdmin: randomUUID(),
};

let schoolId: string;
let schoolName: string;
let applicationId: string;

function user(
  userId: string,
  role: "student" | "parent" | "school",
  extra: Partial<Extract<Actor, { kind: "user" }>> = {},
): Actor {
  return {
    kind: "user",
    userId,
    role,
    schoolIds: [],
    guardedStudentIds: [],
    ...extra,
  };
}

const owner = user(ids.owner, "student");
const stranger = user(ids.stranger, "student");
const guardian = user(ids.guardian, "parent", {
  guardedStudentIds: [ids.owner],
});
// A pending link is not in `guardedStudentIds`: the session builder only
// loads ACTIVE guardianships, so this is exactly how such a parent arrives.
const pendingGuardian = user(ids.pendingGuardian, "parent");
let school: Actor;
const otherSchool = user(ids.otherSchoolAdmin, "school", {
  schoolIds: [randomUUID()],
});

beforeAll(async () => {
  await db()
    .insert(users)
    .values(
      Object.entries(ids).map(([name, id]) => ({
        id,
        email: `messaging-${name}-${id}@example.test`,
        role: name.toLowerCase().includes("school")
          ? ("school" as const)
          : name.toLowerCase().includes("guardian")
            ? ("parent" as const)
            : ("student" as const),
        status: "active" as const,
      })),
    );
  await db()
    .insert(studentProfiles)
    .values({ userId: ids.owner, firstName: "Layla", lastName: "Owner" });

  const [course] = await db()
    .select({ id: courses.id, schoolId: courses.schoolId })
    .from(courses)
    .where(eq(courses.status, "published"))
    .limit(1);
  schoolId = course.schoolId;
  [{ schoolName }] = await db()
    .select({ schoolName: schools.name })
    .from(schools)
    .where(eq(schools.id, schoolId));
  school = user(ids.schoolAdmin, "school", { schoolIds: [schoolId] });

  applicationId = (
    await applicationsService.create(owner, {
      courseId: course.id,
      durationWeeks: 4,
    })
  ).id;
  // Submitted, so the school can see it: a draft is the applicant's alone.
  await applicationsService.transition(owner, applicationId, "submitted");
});

afterAll(async () => {
  // Deleting the application cascades to its conversation and messages,
  // which must go before the users they reference.
  await db()
    .delete(applications)
    .where(eq(applications.studentUserId, ids.owner));
  await db()
    .delete(users)
    .where(inArray(users.id, Object.values(ids)));
});

describe("MessagingService", () => {
  it("starts with an empty thread and no conversation row", async () => {
    await expect(
      messaging.listForApplication(owner, applicationId),
    ).resolves.toEqual([]);
    const rows = await db()
      .select()
      .from(conversations)
      .where(eq(conversations.applicationId, applicationId));
    expect(rows).toHaveLength(0);
  });

  it("lets the applicant and the school write to each other", async () => {
    await messaging.send(owner, applicationId, {
      body: "  Is there a placement test on the first day?  ",
    });
    const thread = await messaging.send(school, applicationId, {
      body: "Yes, on Monday morning.",
    });

    expect(thread.map((m) => m.body)).toEqual([
      // Trimmed on the way in.
      "Is there a placement test on the first day?",
      "Yes, on Monday morning.",
    ]);
    expect(thread.map((m) => m.side)).toEqual(["applicant", "school"]);
    // The school sees the applicant's name and is shown as the school.
    expect(thread[0].senderName).toBe("Layla Owner");
    expect(thread[1].senderName).toBe(schoolName);
    expect(thread[1].mine).toBe(true);
    expect(thread[0].mine).toBe(false);

    // Exactly one conversation, and both writers recorded as participants.
    const [conversation] = await db()
      .select({
        id: conversations.id,
        lastMessageAt: conversations.lastMessageAt,
      })
      .from(conversations)
      .where(eq(conversations.applicationId, applicationId));
    expect(conversation.lastMessageAt).not.toBeNull();
    const participants = await db()
      .select({ userId: conversationParticipants.userId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversation.id));
    expect(participants.map((p) => p.userId).sort()).toEqual(
      [ids.owner, ids.schoolAdmin].sort(),
    );
  });

  it("keeps one thread when two first messages race", async () => {
    // A second application, so this starts with no conversation.
    const [course] = await db()
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.status, "published"))
      .limit(1)
      .offset(1);
    const second = await applicationsService.create(owner, {
      courseId: course.id,
      durationWeeks: 4,
    });

    await Promise.all([
      messaging.send(owner, second.id, { body: "First" }),
      messaging.send(owner, second.id, { body: "Also first" }),
    ]);

    const rows = await db()
      .select({ id: conversations.id })
      .from(conversations)
      .where(eq(conversations.applicationId, second.id));
    expect(rows).toHaveLength(1);
    expect(await messaging.listForApplication(owner, second.id)).toHaveLength(
      2,
    );
  });

  it("lets an active guardian read and write the thread", async () => {
    const thread = await messaging.send(guardian, applicationId, {
      body: "Thank you.",
    });
    expect(thread.at(-1)?.side).toBe("applicant");
  });

  it.each([
    ["another student", () => stranger],
    ["a guardian whose link is only pending", () => pendingGuardian],
    ["another school", () => otherSchool],
  ])("says 'not found' to %s", async (_label, actorFor) => {
    const actor = actorFor();
    // Called one at a time: a promise created before the loop reaches it
    // would reject unobserved.
    for (const attempt of [
      () => messaging.listForApplication(actor, applicationId),
      () => messaging.send(actor, applicationId, { body: "Hello" }),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ code: "not_found" });
    }
  });

  it("keeps the school out of a thread on a draft", async () => {
    // Nothing has been sent to the school yet, so it cannot read or write
    // a thread about it either.
    const [course] = await db()
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.schoolId, schoolId))
      .limit(1);
    const draft = await applicationsService.create(owner, {
      courseId: course.id,
      durationWeeks: 4,
    });
    await expect(
      messaging.send(school, draft.id, { body: "Hello" }),
    ).rejects.toMatchObject({ code: "not_found" });
    // The applicant can still write on their own draft.
    await expect(
      messaging.send(owner, draft.id, { body: "A question first" }),
    ).resolves.toHaveLength(1);
  });

  it("refuses an anonymous visitor", async () => {
    await expect(
      messaging.listForApplication(anonymousActor, applicationId),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("says 'not found' for a malformed or unknown id", async () => {
    for (const id of ["not-a-uuid", randomUUID()]) {
      await expect(
        messaging.listForApplication(owner, id),
      ).rejects.toMatchObject({ code: "not_found" });
    }
  });

  it("refuses an empty, oversized or padded-out message", async () => {
    for (const body of ["", "   ", "x".repeat(MESSAGE_MAX_LENGTH + 1)]) {
      await expect(
        messaging.send(owner, applicationId, { body }),
      ).rejects.toMatchObject({ code: "validation_failed" });
    }
    await expect(
      messaging.send(owner, applicationId, {
        body: "hi",
        senderUserId: ids.schoolAdmin,
      }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("counts only unread messages from the other side", async () => {
    // A fresh, submitted application, so earlier tests' messages do not
    // interfere.
    const [course] = await db()
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.schoolId, schoolId))
      .limit(1);
    const app = await applicationsService.create(owner, {
      courseId: course.id,
      durationWeeks: 4,
    });
    await applicationsService.transition(owner, app.id, "submitted");

    // Nothing to mark yet is not an error.
    await expect(messaging.markRead(school, app.id)).resolves.toBeUndefined();

    await messaging.send(owner, app.id, { body: "First" });
    await messaging.send(owner, app.id, { body: "Second" });

    // The school has two new; the student has none (their own messages).
    expect((await messaging.unreadCounts(school, [app.id])).get(app.id)).toBe(
      2,
    );
    expect((await messaging.unreadCounts(owner, [app.id])).has(app.id)).toBe(
      false,
    );

    await messaging.markRead(school, app.id);
    expect((await messaging.unreadCounts(school, [app.id])).has(app.id)).toBe(
      false,
    );

    await messaging.send(school, app.id, { body: "Reply" });
    expect((await messaging.unreadCounts(owner, [app.id])).get(app.id)).toBe(1);

    // A colleague at the school does not see the school's own reply as new,
    // only the applicant's messages.
    const colleague = user(ids.otherSchoolAdmin, "school", {
      schoolIds: [schoolId],
    });
    expect(
      (await messaging.unreadCounts(colleague, [app.id])).get(app.id),
    ).toBe(2);

    await messaging.markRead(owner, app.id);
    expect((await messaging.unreadCounts(owner, [app.id])).has(app.id)).toBe(
      false,
    );
  });

  it("tells a stranger nothing about someone else's thread", async () => {
    // Passing another application's id must not reveal whether it has
    // messages. The count is filtered through the same access rule.
    expect((await messaging.unreadCounts(stranger, [applicationId])).size).toBe(
      0,
    );
    await expect(
      messaging.markRead(stranger, applicationId),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  // Thirty-one sequential sends, each a rate-limit write, an access check
  // and an insert: well under a second locally, but the default 5s limit
  // was exceeded once on a busy CI runner. The limit is on the test's own
  // wall clock, not on what it asserts.
  it("limits how fast one person can send", { timeout: 20_000 }, async () => {
    // Shared across instances (Postgres), per sender. Last in this file so
    // the burst does not eat into the other tests' allowance.
    await clearAttemptsWithPrefix(`message:${ids.owner}`);
    for (let i = 0; i < MESSAGE_LIMIT.limit; i += 1) {
      await messaging.send(owner, applicationId, { body: `Message ${i}` });
    }
    await expect(
      messaging.send(owner, applicationId, { body: "One too many" }),
    ).rejects.toMatchObject({ code: "rate_limited" });
    await clearAttemptsWithPrefix(`message:${ids.owner}`);
  });
});
