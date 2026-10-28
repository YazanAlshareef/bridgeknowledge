import { randomUUID } from "node:crypto";

import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applicationJourneySteps,
  applications,
  careTaskEvents,
  careTasks,
  courses,
  users,
} from "@/server/db/schema";
import { ApplicationService } from "@/server/services/application.service";
import { CareTaskService } from "@/server/services/care-task.service";

import {
  anonymous,
  createAdmin,
  expectAppError as expectAppErrorWith,
  expectDbRefusal as expectDbRefusalWith,
  purgeTestData,
  runtime,
  userActor,
} from "./ai-agents-kit";

/**
 * Student Care (D-0048) against a real Postgres. The scan opens a care task
 * for a stalled or blocked journey step and nothing else: it changes no
 * application and sends nothing. Staff close tasks; history cannot be edited.
 */

const expectAppError = (
  work: PromiseLike<unknown>,
  code: Parameters<typeof expectAppErrorWith>[1],
) => expectAppErrorWith(async () => work, code);
const expectDbRefusal = (work: PromiseLike<unknown>, needle: string) =>
  expectDbRefusalWith(async () => work, needle);

const care = new CareTaskService();
const apps = new ApplicationService();
const DAY = 24 * 60 * 60 * 1000;
const ids = { en: randomUUID(), ar: randomUUID() };
const student = (userId: string): Actor => ({
  kind: "user",
  userId,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
});
let admin: Awaited<ReturnType<typeof createAdmin>>;
let courseId: string;
const madeApplications: string[] = [];

async function makeApplication(
  who: keyof typeof ids,
  status: (typeof applications.$inferSelect)["status"] = "confirmed",
): Promise<string> {
  const created = await apps.create(student(ids[who]), {
    courseId,
    durationWeeks: 4,
  });
  madeApplications.push(created.id);
  await db()
    .update(applications)
    .set({ status })
    .where(eq(applications.id, created.id));
  return created.id;
}

async function setStep(
  applicationId: string,
  stage: (typeof applicationJourneySteps.$inferSelect)["stage"],
  status: (typeof applicationJourneySteps.$inferSelect)["status"],
  daysAgo: number,
) {
  const updatedAt = new Date(Date.now() - daysAgo * DAY);
  await db()
    .insert(applicationJourneySteps)
    .values({ applicationId, stage, status, updatedAt })
    .onConflictDoUpdate({
      target: [
        applicationJourneySteps.applicationId,
        applicationJourneySteps.stage,
      ],
      set: { status, updatedAt },
    });
}

const tasksOf = (applicationId: string) =>
  db()
    .select()
    .from(careTasks)
    .where(eq(careTasks.applicationId, applicationId));

/** A new application's own steps must not matter to the test; put them right. */
async function quiet(applicationId: string) {
  await db()
    .update(applicationJourneySteps)
    .set({ status: "not_started", updatedAt: new Date() })
    .where(eq(applicationJourneySteps.applicationId, applicationId));
}

beforeAll(async () => {
  admin = await createAdmin();
  await db()
    .insert(users)
    .values([
      {
        id: ids.en,
        email: `care-en-${ids.en}@example.test`,
        role: "student" as const,
        status: "active" as const,
        preferredLocale: "en",
      },
      {
        id: ids.ar,
        email: `care-ar-${ids.ar}@example.test`,
        role: "student" as const,
        status: "active" as const,
        preferredLocale: "ar",
      },
    ]);
  const [course] = await db()
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.status, "published"))
    .limit(1);
  courseId = course.id;
});

afterAll(async () => {
  if (madeApplications.length > 0) {
    await db()
      .delete(applications)
      .where(inArray(applications.id, madeApplications));
  }
  await db()
    .delete(users)
    .where(inArray(users.id, Object.values(ids)));
  await purgeTestData();
});

describe("the scan", () => {
  it("opens a task for a step blocked for four days, with a draft in the student's language", async () => {
    const en = await makeApplication("en");
    const ar = await makeApplication("ar");
    for (const id of [en, ar]) {
      await quiet(id);
      await setStep(id, "visa", "blocked", 4);
    }
    const result = await care.scan(runtime, new Date());
    expect(result.opened).toBeGreaterThanOrEqual(2);

    const [enTask] = await tasksOf(en);
    expect(enTask).toMatchObject({
      stage: "visa",
      kind: "blocked_stage",
      status: "open",
      closedAt: null,
    });
    expect(enTask.draft).not.toMatch(/[؀-ۿ]/);
    const [arTask] = await tasksOf(ar);
    expect(arTask.draft).toMatch(/[؀-ۿ]/);

    const events = await db()
      .select()
      .from(careTaskEvents)
      .where(eq(careTaskEvents.taskId, enTask.id));
    expect(events.map((e) => e.kind)).toEqual(["opened"]);
    expect(events[0].actorUserId).toBeNull();
  });

  it("opens a task for a step in progress for eight days, but not for two", async () => {
    const id = await makeApplication("en");
    await quiet(id);
    await setStep(id, "accommodation", "in_progress", 8);
    await setStep(id, "flight", "in_progress", 2);
    await care.scan(runtime, new Date());
    const rows = await tasksOf(id);
    expect(rows.map((t) => [t.stage, t.kind])).toEqual([
      ["accommodation", "stalled_stage"],
    ]);
  });

  it("adds nothing the second time", async () => {
    const id = await makeApplication("en");
    await quiet(id);
    await setStep(id, "visa", "blocked", 5);
    await care.scan(runtime, new Date());
    const before = await tasksOf(id);
    await care.scan(runtime, new Date());
    expect(await tasksOf(id)).toHaveLength(before.length);
    expect(before).toHaveLength(1);
  });

  it("ignores drafts and applications that are over", async () => {
    for (const status of ["draft", "rejected", "withdrawn"] as const) {
      const id = await makeApplication("en", status);
      await quiet(id);
      await setStep(id, "visa", "blocked", 30);
      await care.scan(runtime, new Date());
      expect(await tasksOf(id)).toHaveLength(0);
    }
  });

  it("closes a task when the step moves on, and says why", async () => {
    const id = await makeApplication("en");
    await quiet(id);
    await setStep(id, "visa", "blocked", 5);
    await care.scan(runtime, new Date());
    const [task] = await tasksOf(id);
    expect(task.status).toBe("open");

    await setStep(id, "visa", "complete", 0);
    const result = await care.scan(runtime, new Date());
    expect(result.movedOn).toBeGreaterThanOrEqual(1);
    const [closed] = await tasksOf(id);
    expect(closed).toMatchObject({
      status: "done",
      closedNote: "The stage moved on.",
      closedByUserId: null,
    });
    expect(closed.closedAt).not.toBeNull();
    const kinds = (
      await db()
        .select()
        .from(careTaskEvents)
        .where(eq(careTaskEvents.taskId, task.id))
    ).map((e) => e.kind);
    expect(kinds.sort()).toEqual(["moved_on", "opened"]);
  });

  it("does not close a task just because the scan's list was cut short", async () => {
    const a = await makeApplication("en");
    const b = await makeApplication("ar");
    await quiet(a);
    await quiet(b);
    await setStep(a, "visa", "blocked", 5);
    await setStep(b, "visa", "blocked", 6);
    await care.scan(runtime, new Date());
    expect((await tasksOf(a))[0].status).toBe("open");
    expect((await tasksOf(b))[0].status).toBe("open");

    // A scan that can only see one step (the oldest) has no proof about the other.
    const capped = await care.scan(runtime, new Date(), 1);
    expect(capped.movedOn).toBe(0);
    expect((await tasksOf(a))[0].status).toBe("open");
    expect((await tasksOf(b))[0].status).toBe("open");
  });

  it("changes no application and leaves the journey steps as they were", async () => {
    const id = await makeApplication("en");
    await quiet(id);
    await setStep(id, "visa", "blocked", 5);
    const readApp = async () =>
      (
        await db().select().from(applications).where(eq(applications.id, id))
      )[0];
    const readSteps = async () =>
      db()
        .select()
        .from(applicationJourneySteps)
        .where(eq(applicationJourneySteps.applicationId, id));
    const [appBefore, stepsBefore] = [await readApp(), await readSteps()];
    await care.scan(runtime, new Date());
    expect(await readApp()).toEqual(appBefore);
    expect(await readSteps()).toEqual(stepsBefore);
  });

  it("is for the runtime only", async () => {
    await expectAppError(care.scan(admin.actor, new Date()), "forbidden");
    await expectAppError(care.scan(anonymous, new Date()), "unauthenticated");
    await expectAppError(
      care.scan(userActor("student", ids.en), new Date()),
      "forbidden",
    );
  });
});

describe("closing a task", () => {
  async function openTask() {
    const id = await makeApplication("en");
    await quiet(id);
    await setStep(id, "visa", "blocked", 5);
    await care.scan(runtime, new Date());
    return (await tasksOf(id))[0];
  }

  it("lets an administrator mark it done, once, and records who", async () => {
    const task = await openTask();
    const closed = await care.close(admin.actor, task.id, {
      action: "done",
      note: "  Phoned the family.  ",
    });
    expect(closed).toMatchObject({
      status: "done",
      closedNote: "Phoned the family.",
      closedByUserId: admin.userId,
    });
    const events = await db()
      .select()
      .from(careTaskEvents)
      .where(eq(careTaskEvents.taskId, task.id));
    expect(events.map((e) => [e.kind, e.actorUserId])).toContainEqual([
      "done",
      admin.userId,
    ]);
    await expectAppError(
      care.close(admin.actor, task.id, { action: "dismiss" }),
      "conflict",
    );
  });

  it("lets an administrator dismiss it, and a new one can open if the step stalls again", async () => {
    const task = await openTask();
    await care.close(admin.actor, task.id, { action: "dismiss" });
    expect((await tasksOf(task.applicationId))[0].status).toBe("dismissed");
    await care.scan(runtime, new Date());
    const rows = await tasksOf(task.applicationId);
    expect(rows.map((t) => t.status).sort()).toEqual(["dismissed", "open"]);
  });

  it("refuses anyone who is not an administrator", async () => {
    const task = await openTask();
    await expectAppError(
      care.close(anonymous, task.id, { action: "done" }),
      "unauthenticated",
    );
    await expectAppError(
      care.close(userActor("student", ids.en), task.id, { action: "done" }),
      "forbidden",
    );
    // The runtime is not a person; the admin-only check treats it as no one.
    await expectAppError(
      care.close(runtime, task.id, { action: "done" }),
      "unauthenticated",
    );
    expect((await tasksOf(task.applicationId))[0].status).toBe("open");
  });

  it("rejects a bad id, an unknown action and extra fields", async () => {
    const task = await openTask();
    await expectAppError(
      care.close(admin.actor, "not-a-uuid", { action: "done" }),
      "not_found",
    );
    await expectAppError(
      care.close(admin.actor, randomUUID(), { action: "done" }),
      "not_found",
    );
    await expectAppError(
      care.close(admin.actor, task.id, { action: "send" }),
      "validation_failed",
    );
    await expectAppError(
      care.close(admin.actor, task.id, { action: "done", status: "open" }),
      "validation_failed",
    );
    await expectAppError(
      care.close(admin.actor, task.id, {
        action: "done",
        note: "x".repeat(501),
      }),
      "validation_failed",
    );
  });
});

describe("listing", () => {
  it("shows tasks to an administrator with the application reference, and to nobody else", async () => {
    const id = await makeApplication("en");
    await quiet(id);
    await setStep(id, "visa", "blocked", 5);
    await care.scan(runtime, new Date());
    const open = await care.list(admin.actor, { status: "open" });
    const mine = open.find((t) => t.applicationId === id);
    expect(mine?.applicationReference).toMatch(/^BK-/);
    expect(open.every((t) => t.status === "open")).toBe(true);
    await expectAppError(care.list(anonymous), "unauthenticated");
    await expectAppError(care.list(userActor("student", ids.en)), "forbidden");
    await expectAppError(care.list(runtime), "unauthenticated");
  });
});

describe("what the database itself refuses", () => {
  async function aTask() {
    const id = await makeApplication("en");
    await quiet(id);
    await setStep(id, "visa", "blocked", 5);
    await care.scan(runtime, new Date());
    return (await tasksOf(id))[0];
  }

  it("refuses a second open task for the same step and kind", async () => {
    const task = await aTask();
    await expectDbRefusal(
      db().insert(careTasks).values({
        applicationId: task.applicationId,
        stage: task.stage,
        kind: task.kind,
        draft: "Another.",
      }),
      "care_tasks_open_unique",
    );
  });

  it("refuses a closed task with no close time, and an open one with a close time", async () => {
    const task = await aTask();
    await expectDbRefusal(
      db()
        .update(careTasks)
        .set({ status: "done" })
        .where(eq(careTasks.id, task.id)),
      "care_tasks_closed_iff",
    );
    await expectDbRefusal(
      db()
        .update(careTasks)
        .set({ closedAt: new Date() })
        .where(eq(careTasks.id, task.id)),
      "care_tasks_closed_iff",
    );
  });

  it("refuses an unknown kind or status", async () => {
    const task = await aTask();
    await expectDbRefusal(
      db()
        .update(careTasks)
        .set({ kind: "send_email" })
        .where(eq(careTasks.id, task.id)),
      "care_tasks_kind_known",
    );
    await expectDbRefusal(
      db()
        .update(careTasks)
        .set({ status: "sent", closedAt: new Date() })
        .where(eq(careTasks.id, task.id)),
      "care_tasks_status_known",
    );
  });

  it("keeps history append-only", async () => {
    const task = await aTask();
    await expectDbRefusal(
      db()
        .update(careTaskEvents)
        .set({ summary: "Rewritten." })
        .where(eq(careTaskEvents.taskId, task.id)),
      "history and cannot be updated",
    );
    expect(
      await db()
        .select({ id: careTaskEvents.id })
        .from(careTaskEvents)
        .where(
          and(
            eq(careTaskEvents.taskId, task.id),
            eq(careTaskEvents.kind, "opened"),
          ),
        ),
    ).toHaveLength(1);
  });
});
