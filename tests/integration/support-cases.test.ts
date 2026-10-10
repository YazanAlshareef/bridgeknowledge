import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { applications, courses, supportCases, users } from "@/server/db/schema";
import { clearAttemptsWithPrefix } from "@/server/security/rate-limit";
import { ApplicationService } from "@/server/services/application.service";
import { SupportCaseService } from "@/server/services/support-case.service";

import {
  anonymous,
  createAdmin,
  purgeTestData,
  runtime,
} from "./ai-agents-kit";

const cases = new SupportCaseService();
const apps = new ApplicationService();
const ids = { alice: randomUUID(), bob: randomUUID() };
const student = (userId: string): Actor => ({
  kind: "user",
  userId,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
});
const alice = student(ids.alice);
const bob = student(ids.bob);
let admin: Awaited<ReturnType<typeof createAdmin>>;
let aliceApplication: string;

beforeAll(async () => {
  admin = await createAdmin();
  await db()
    .insert(users)
    .values(
      Object.entries(ids).map(([name, id]) => ({
        id,
        email: `${name}-${id}@example.test`,
        role: "student" as const,
        status: "active" as const,
      })),
    );
  const [course] = await db()
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.status, "published"))
    .limit(1);
  aliceApplication = (
    await apps.create(alice, { courseId: course.id, durationWeeks: 4 })
  ).id;
});

afterAll(async () => {
  await db()
    .delete(applications)
    .where(eq(applications.studentUserId, ids.alice));
  await db()
    .delete(users)
    .where(inArray(users.id, Object.values(ids)));
  for (const id of Object.values(ids))
    await clearAttemptsWithPrefix(`support-case:${id}`);
  await purgeTestData();
});

describe("creating a support request", () => {
  it("belongs to its author, gets a reference, and starts open", async () => {
    const c = await cases.create(alice, {
      message: "I cannot find my offer letter.",
    });
    expect(c).toMatchObject({
      status: "open",
      locale: "en",
      applicationId: null,
    });
    expect(c.reference).toMatch(/^SUP-[A-Z0-9]{8}$/);
    expect(c.subject).toBe("I cannot find my offer letter.");
  });

  it("masks secrets and card numbers but keeps the person's words", async () => {
    const c = await cases.create(alice, {
      message:
        "My card 4242 4242 4242 4242 was charged. Token Bearer abcdefghijklmnop1234567890xyz",
    });
    expect(c.message).not.toContain("4242 4242");
    expect(c.message).not.toContain("abcdefghijklmnop1234567890xyz");
    expect(c.message).toContain("was charged");
  });

  it("lets a person attach their own application", async () => {
    const c = await cases.create(alice, {
      message: "Question about this application",
      applicationId: aliceApplication,
    });
    expect(c.applicationId).toBe(aliceApplication);
  });

  it("refuses to attach someone else's application, exactly as if it did not exist", async () => {
    const other = await cases
      .create(bob, { message: "x y z", applicationId: aliceApplication })
      .catch((e) => e);
    const missing = await cases
      .create(bob, { message: "x y z", applicationId: randomUUID() })
      .catch((e) => e);
    expect(other.code).toBe("not_found");
    expect(missing.code).toBe("not_found");
    expect(other.message).toBe(missing.message);
  });

  it("needs a signed-in person and valid input", async () => {
    await expect(
      cases.create(anonymous, { message: "hello there" }),
    ).rejects.toMatchObject({ code: "unauthenticated" });
    await expect(
      cases.create(runtime, { message: "hello there" }),
    ).rejects.toBeDefined();
    await expect(cases.create(alice, { message: "x" })).rejects.toMatchObject({
      code: "validation_failed",
    });
    await expect(
      cases.create(alice, { message: "x".repeat(2001) }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      cases.create(alice, { message: "hello", extra: 1 }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("limits how many a person can send in a short time", async () => {
    await clearAttemptsWithPrefix(`support-case:${ids.bob}`);
    for (let i = 0; i < 5; i++)
      await cases.create(bob, { message: `question number ${i}` });
    await expect(
      cases.create(bob, { message: "one more please" }),
    ).rejects.toMatchObject({ code: "rate_limited" });
  });
});

describe("long and expanding text", () => {
  it("accepts a long first line and text that grows when it is redacted", async () => {
    const long = await cases.create(alice, { message: "word ".repeat(40) });
    expect(long.subject.length).toBeLessThanOrEqual(120);
    const growing = await cases.create(alice, {
      message: "+1234567890 ".repeat(160),
    });
    expect(growing.message.length).toBeLessThanOrEqual(2000);
  });
});

describe("what the author sees", () => {
  it("shows no staff or user ids", async () => {
    const mine = (await cases.listMine(alice))[0];
    expect(Object.keys(mine)).not.toContain("userId");
    expect(Object.keys(mine)).not.toContain("assignedToUserId");
  });

  it("withholds the staff reply and the link once the author can no longer open the application", async () => {
    const guardian: Actor = {
      kind: "user",
      userId: ids.bob,
      role: "parent",
      schoolIds: [],
      guardedStudentIds: [ids.alice],
    };
    await clearAttemptsWithPrefix(`support-case:${ids.bob}`);
    const c = await cases.create(guardian, {
      message: "About my child's application",
      applicationId: aliceApplication,
    });
    await cases.update(admin.actor, c.id, {
      status: "resolved",
      resolutionNote: "Her offer is on its way.",
    });
    expect((await cases.getMine(guardian, c.id)).resolutionNote).toBe(
      "Her offer is on its way.",
    );

    // The guardianship ends: the same person, no longer guarding that student.
    const after = { ...guardian, guardedStudentIds: [] } as Actor;
    const seen = await cases.getMine(after, c.id);
    expect(seen).toMatchObject({ resolutionNote: null, applicationId: null });
    expect(
      (await cases.listMine(after)).find((x) => x.id === c.id),
    ).toMatchObject({ resolutionNote: null });
  });
});

describe("who can read a request", () => {
  it("only its author sees it; another customer gets a 404", async () => {
    const c = await cases
      .create(alice, { message: "Private question about my money" })
      .catch(() => null);
    const own = c ?? (await cases.listMine(alice))[0];
    expect((await cases.getMine(alice, own.id)).id).toBe(own.id);
    await expect(cases.getMine(bob, own.id)).rejects.toMatchObject({
      code: "not_found",
    });
    expect((await cases.listMine(bob)).map((x) => x.id)).not.toContain(own.id);
    await expect(cases.getMine(anonymous, own.id)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    await expect(cases.getMine(alice, "not-a-uuid")).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

describe("staff handling", () => {
  it("lists all requests for administrators only", async () => {
    const all = await cases.listAll(admin.actor);
    expect(all.length).toBeGreaterThan(0);
    expect(all[0].email).toContain("@");
    await expect(cases.listAll(alice)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(cases.listAll(anonymous)).rejects.toMatchObject({
      code: "unauthenticated",
    });
  });

  it("answers a bad status filter with a validation error, not a crash", async () => {
    await expect(cases.listAll(admin.actor, "bogus")).rejects.toMatchObject({
      code: "validation_failed",
    });
  });

  it("moves through allowed statuses, stamps resolution, and refuses the rest", async () => {
    const c = (await cases.listMine(alice))[0];
    const working = await cases.update(admin.actor, c.id, {
      status: "in_progress",
      assignToMe: true,
    });
    expect(working).toMatchObject({
      status: "in_progress",
      assignedToUserId: admin.userId,
      resolvedAt: null,
    });
    const done = await cases.update(admin.actor, c.id, {
      status: "resolved",
      resolutionNote: "Sent the letter again.",
    });
    expect(done.resolvedAt).toBeInstanceOf(Date);
    expect(done.resolutionNote).toBe("Sent the letter again.");
    const reopened = await cases.update(admin.actor, c.id, { status: "open" });
    expect(reopened.resolvedAt).toBeNull();
    await cases.update(admin.actor, c.id, { status: "closed" });
    await expect(
      cases.update(admin.actor, c.id, { status: "open" }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      cases.update(alice, c.id, { status: "closed" }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("the database refuses a resolved request with no resolution time", async () => {
    const c = (await cases.listMine(alice))[1];
    await expect(
      db()
        .update(supportCases)
        .set({ status: "resolved" })
        .where(eq(supportCases.id, c.id)),
    ).rejects.toBeDefined();
  });
});
