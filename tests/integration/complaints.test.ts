import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applications,
  complaintEvents,
  complaints,
  courses,
  users,
} from "@/server/db/schema";
import { clearAttemptsWithPrefix } from "@/server/security/rate-limit";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";
import { ApplicationService } from "@/server/services/application.service";
import { ComplaintService } from "@/server/services/complaint.service";

import {
  anonymous,
  createAdmin,
  expectAppError,
  expectDbRefusal,
  purgeTestData,
} from "./ai-agents-kit";

const service = new ComplaintService();
const registry = new AiAgentRegistryService();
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
    await clearAttemptsWithPrefix(`complaint:${id}`);
  await purgeTestData();
});

async function reset() {
  for (const id of Object.values(ids))
    await clearAttemptsWithPrefix(`complaint:${id}`);
}

describe("filing a complaint", () => {
  it("records a low-severity one as new, with a reference, and shows the owner no internals", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    expect(c).toMatchObject({ status: "new", applicationId: null });
    expect(c.reference).toMatch(/^CMP-[A-Z0-9]{8}$/);
    for (const hidden of ["severity", "flags", "draftReply", "category"]) {
      expect(c).not.toHaveProperty(hidden);
    }
  });

  it("escalates a payment complaint, prepares a staff-only draft and records what happened", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "I was charged twice and I want my money back, this is wrong.",
    });
    // The author is not told it was ranked serious: the status is the same.
    expect(c.status).toBe("new");
    const detail = await service.get(admin.actor, c.id);
    expect(detail.complaint).toMatchObject({
      category: "payment",
      severity: "high",
      escalated: true,
    });
    expect(detail.complaint.draftReply).toMatch(/has not been sent/);
    expect(detail.events.map((e) => e.kind)).toEqual([
      "filed",
      "escalated",
      "draft_prepared",
    ]);
  });

  it("marks safety words urgent in Arabic and drafts in Arabic", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "حصل تحرش في السكن وأريد أن يتدخل أحد فورًا",
      locale: "ar",
    });
    const detail = await service.get(admin.actor, c.id);
    expect(detail.complaint).toMatchObject({
      severity: "urgent",
      escalated: true,
      locale: "ar",
    });
    expect(detail.complaint.draftReply).toContain("مسودة");
  });

  it("masks card numbers but keeps the person's words", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "My card 4242 4242 4242 4242 was charged and nobody replied.",
    });
    expect(c.message).not.toContain("4242 4242");
    expect(c.message).toContain("nobody replied");
  });

  it("makes the agent connected and sends no message and no refund", async () => {
    const detail = await registry.get(admin.actor, "complaints");
    expect(detail.implementationStatus).toBe("connected");
    expect(detail.permittedTools).toEqual([
      "complaint.triage",
      "knowledge.search",
      "ticket.escalate",
    ]);
    expect(detail.permittedTools).not.toContain("message.send_customer");
    expect(detail.permittedTools).not.toContain("refund.issue");
  });

  it("still records the complaint, without a draft, while the agent is paused", async () => {
    await reset();
    await registry.control(admin.actor, "complaints", { action: "pause" });
    try {
      const c = await service.file(alice, {
        message: "Nobody has answered me in a week and I am very unhappy.",
      });
      const detail = await service.get(admin.actor, c.id);
      expect(detail.complaint.draftReply).toBeNull();
      expect(detail.events.map((e) => e.kind)).toEqual(["filed"]);
    } finally {
      await registry.control(admin.actor, "complaints", { action: "resume" });
    }
  });

  it("validates input and limits how fast one person can file", async () => {
    await reset();
    await expectAppError(
      () => service.file(alice, { message: "short" }),
      "validation_failed",
    );
    await expectAppError(
      () => service.file(alice, { message: "x".repeat(2001) }),
      "validation_failed",
    );
    await expectAppError(
      () =>
        service.file(alice, {
          message: "A valid complaint text here",
          surprise: 1,
        }),
      "validation_failed",
    );
    await expectAppError(
      () => service.file(anonymous, { message: "A valid complaint text here" }),
      "unauthenticated",
    );
    for (let i = 0; i < 3; i++) {
      await service.file(alice, {
        message: `Complaint number ${i} about slow replies and waiting.`,
      });
    }
    await expect(
      service.file(alice, { message: "One complaint too many in a row." }),
    ).rejects.toBeDefined();
  });
});

describe("who can see a complaint", () => {
  it("lets only the author, and staff, read it; another student gets not found", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "The course was not what the website described to me.",
    });
    expect((await service.getMine(alice, c.id)).id).toBe(c.id);
    expect(await service.listMine(bob)).toEqual([]);
    await expectAppError(() => service.getMine(bob, c.id), "not_found");
    await expectAppError(() => service.get(alice, c.id), "forbidden");
    await expectAppError(() => service.listAll(alice), "forbidden");
    await expectAppError(
      () => service.update(alice, c.id, { status: "closed" }),
      "forbidden",
    );
  });

  it("lets a student attach only an application they can open", async () => {
    await reset();
    const mine = await service.file(alice, {
      message: "There is a problem with my application and nobody helps.",
      applicationId: aliceApplication,
    });
    expect(mine.applicationId).toBe(aliceApplication);
    await expectAppError(
      () =>
        service.file(bob, {
          message: "There is a problem with this application, I think.",
          applicationId: aliceApplication,
        }),
      "not_found",
    );
  });
});

describe("staff handling", () => {
  it("lists the most severe first", async () => {
    await reset();
    await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await service.file(alice, {
      message: "I think this is a scam and I will contact the police.",
    });
    const rows = await service.listAll(admin.actor, "new");
    expect(rows.length).toBeGreaterThan(0);
    const all = await service.listAll(admin.actor);
    const order = ["urgent", "high", "medium", "low"];
    const ranks = all.map((r) => order.indexOf(r.complaint.severity));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it("will not resolve without a note, and the person sees the note only after staff write it", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "I was charged twice and I would like it looked at please.",
    });
    await expectAppError(
      () => service.update(admin.actor, c.id, { status: "resolved" }),
      "conflict",
    );
    await service.update(admin.actor, c.id, {
      status: "in_progress",
      assignToMe: true,
    });
    expect((await service.getMine(alice, c.id)).resolutionNote).toBeNull();
    const done = await service.update(admin.actor, c.id, {
      status: "resolved",
      resolutionNote: "We checked the charge and corrected it.",
    });
    expect(done.resolvedAt).not.toBeNull();
    expect((await service.getMine(alice, c.id)).resolutionNote).toBe(
      "We checked the charge and corrected it.",
    );
    const kinds = (await service.get(admin.actor, c.id)).events.map(
      (e) => e.kind,
    );
    expect(kinds).toEqual(
      expect.arrayContaining(["status_changed", "note_set", "assigned"]),
    );
  });

  it("refuses an impossible transition and leaves a closed complaint closed", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await expectAppError(
      () => service.update(admin.actor, c.id, { status: "resolved" }),
      "conflict",
    );
    await service.update(admin.actor, c.id, { status: "closed" });
    await expectAppError(
      () => service.update(admin.actor, c.id, { status: "in_progress" }),
      "conflict",
    );
  });

  it("withholds the staff reply once the author loses the application", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "There is a problem with my application and nobody helps.",
      applicationId: aliceApplication,
    });
    await service.update(admin.actor, c.id, {
      status: "in_progress",
    });
    await service.update(admin.actor, c.id, {
      status: "resolved",
      resolutionNote: "We contacted the school about your application.",
    });
    expect((await service.getMine(alice, c.id)).resolutionNote).not.toBeNull();
    // Bob cannot open Alice's application, so the same projection for him
    // (if it were his) would withhold the note; assert the rule directly.
    await db()
      .update(complaints)
      .set({ userId: ids.bob })
      .where(eq(complaints.id, c.id));
    const seenByBob = await service.getMine(bob, c.id);
    expect(seenByBob.resolutionNote).toBeNull();
    expect(seenByBob.applicationId).toBeNull();
  });
});

describe("database rules", () => {
  it("never lets a complaint be resolved without a note, whatever the code does", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await expectDbRefusal(
      () =>
        db()
          .update(complaints)
          .set({ status: "resolved", resolvedAt: new Date() })
          .where(eq(complaints.id, c.id)),
      "complaints_resolved_has_note",
    );
  });

  it("keeps the history: an event cannot be edited", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await expectDbRefusal(
      () =>
        db()
          .update(complaintEvents)
          .set({ summary: "rewritten" })
          .where(eq(complaintEvents.complaintId, c.id)),
      "complaint_events is history",
    );
  });

  it("removes a person's complaints and history with their account", async () => {
    const id = randomUUID();
    await db()
      .insert(users)
      .values({
        id,
        email: `erase-${id}@example.test`,
        role: "student",
        status: "active",
      });
    const c = await service.file(student(id), {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await db().delete(users).where(eq(users.id, id));
    expect(
      await db().select().from(complaints).where(eq(complaints.id, c.id)),
    ).toEqual([]);
    expect(
      await db()
        .select()
        .from(complaintEvents)
        .where(eq(complaintEvents.complaintId, c.id)),
    ).toEqual([]);
    await clearAttemptsWithPrefix(`complaint:${id}`);
  });
});

describe("review findings", () => {
  it("lets a staff account that handled a complaint be deleted, and keeps the history", async () => {
    await reset();
    const other = await createAdmin();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await service.update(other.actor, c.id, { status: "in_progress" });
    await db().delete(users).where(eq(users.id, other.userId));
    const events = await db()
      .select()
      .from(complaintEvents)
      .where(eq(complaintEvents.complaintId, c.id));
    const changed = events.find((e) => e.kind === "status_changed");
    expect(changed).toBeDefined();
    expect(changed!.actorUserId).toBeNull();
  });

  it("still refuses to rewrite what an event says", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await expectDbRefusal(
      () =>
        db()
          .update(complaintEvents)
          .set({ kind: "forged", actorUserId: null })
          .where(eq(complaintEvents.complaintId, c.id)),
      "complaint_events is history",
    );
  });

  it("shows open complaints before finished ones", async () => {
    await reset();
    const done = await service.file(alice, {
      message: "I think this is a scam and I will contact the police.",
    });
    await service.update(admin.actor, done.id, { status: "in_progress" });
    await service.update(admin.actor, done.id, {
      status: "resolved",
      resolutionNote: "Checked and passed to the right person.",
    });
    const open = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    const rows = await service.listAll(admin.actor);
    const order = rows.map((r) => r.complaint.id);
    expect(order.indexOf(open.id)).toBeLessThan(order.indexOf(done.id));
  });

  it("does not let a closed complaint be changed, words included", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await service.update(admin.actor, c.id, { status: "in_progress" });
    await service.update(admin.actor, c.id, {
      status: "resolved",
      resolutionNote: "Done.",
    });
    await service.update(admin.actor, c.id, { status: "closed" });
    await expectAppError(
      () => service.update(admin.actor, c.id, { resolutionNote: "Rewritten." }),
      "conflict",
    );
  });

  it("keeps the first handler's assignment when another staff member updates", async () => {
    await reset();
    const second = await createAdmin();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await service.update(admin.actor, c.id, {
      status: "in_progress",
      assignToMe: true,
    });
    const after = await service.update(second.actor, c.id, {
      resolutionNote: "Looking at it.",
      assignToMe: true,
    });
    expect(after.assignedToUserId).toBe(admin.userId);
  });
});

describe("pre-merge fixes", () => {
  it("lets staff correct a wrong severity and category, and records it", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    const before = await service.get(admin.actor, c.id);
    expect(before.complaint).toMatchObject({
      severity: "low",
      escalated: false,
    });
    const after = await service.update(admin.actor, c.id, {
      severity: "urgent",
      category: "conduct",
    });
    expect(after).toMatchObject({
      severity: "urgent",
      category: "conduct",
      escalated: true,
    });
    const kinds = (await service.get(admin.actor, c.id)).events.map(
      (e) => e.kind,
    );
    expect(kinds).toEqual(
      expect.arrayContaining(["severity_changed", "category_changed"]),
    );
    // The author still sees none of it.
    expect(await service.getMine(alice, c.id)).not.toHaveProperty("severity");
  });

  it("refuses a severity change from anyone but staff, and a made-up severity", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await expectAppError(
      () => service.update(alice, c.id, { severity: "low" }),
      "forbidden",
    );
    await expectAppError(
      () => service.update(admin.actor, c.id, { severity: "catastrophic" }),
      "validation_failed",
    );
  });

  it("counts only open high or urgent complaints for staff", async () => {
    await reset();
    const base = await service.countNeedingAttention(admin.actor);
    const serious = await service.file(alice, {
      message: "I think this is a scam and I will contact the police.",
    });
    await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    expect(await service.countNeedingAttention(admin.actor)).toBe(base + 1);
    await service.update(admin.actor, serious.id, { status: "in_progress" });
    await service.update(admin.actor, serious.id, {
      status: "resolved",
      resolutionNote: "Handled.",
    });
    expect(await service.countNeedingAttention(admin.actor)).toBe(base);
    await expectAppError(
      () => service.countNeedingAttention(alice),
      "forbidden",
    );
  });

  it("tells staff how many days a complaint has been open", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    const row = (await service.listAll(admin.actor)).find(
      (r) => r.complaint.id === c.id,
    );
    expect(row?.ageDays).toBe(0);
  });
});

describe("second review fixes", () => {
  it("refuses control characters instead of failing in the database", async () => {
    await reset();
    await expectAppError(
      () =>
        service.file(alice, {
          message: "Your reply was slow\u0000 and I was waiting a week.",
        }),
      "validation_failed",
    );
  });

  it("counts an unopened complaint after two days, whatever its rank", async () => {
    await reset();
    const base = await service.countNeedingAttention(admin.actor);
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    expect(await service.countNeedingAttention(admin.actor)).toBe(base);
    await db()
      .update(complaints)
      .set({ createdAt: new Date(Date.now() - 3 * 86_400_000) })
      .where(eq(complaints.id, c.id));
    expect(await service.countNeedingAttention(admin.actor)).toBe(base + 1);
  });

  it("records when staff escalate by raising the severity", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    await service.update(admin.actor, c.id, { severity: "high" });
    const kinds = (await service.get(admin.actor, c.id)).events.map(
      (e) => e.kind,
    );
    expect(kinds).toContain("escalated");
  });

  it("gives every complaint the same draft, whatever its rank", async () => {
    await reset();
    const serious = await service.file(alice, {
      message: "I think this is a scam and I will contact the police.",
    });
    const ordinary = await service.file(alice, {
      message: "Your reply was slow and I was waiting a week for an answer.",
    });
    const a = (await service.get(admin.actor, serious.id)).complaint.draftReply;
    const b = (await service.get(admin.actor, ordinary.id)).complaint
      .draftReply;
    expect(a).toBe(b);
  });
});

describe("staff decide whether a complaint stays escalated", () => {
  it("clears a wrong escalation when staff lower the severity", async () => {
    await reset();
    const c = await service.file(alice, {
      message: "The staff showed great courtesy but the tennis court is shut.",
    });
    await service.update(admin.actor, c.id, { severity: "urgent" });
    expect((await service.get(admin.actor, c.id)).complaint.escalated).toBe(
      true,
    );
    await service.update(admin.actor, c.id, { severity: "low" });
    expect((await service.get(admin.actor, c.id)).complaint.escalated).toBe(
      false,
    );
  });
});
