import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  admissionsEnquiries,
  admissionsEvents,
  aiAgents,
  applications,
  courses,
  studentProfiles,
  users,
} from "@/server/db/schema";
import {
  AdmissionsService,
  enquiryTextHash,
} from "@/server/services/admissions.service";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";
import { ApplicationService } from "@/server/services/application.service";

import {
  anonymous,
  createAdmin,
  expectAppError,
  expectDbRefusal,
  purgeTestData,
  storedTextFor,
} from "./ai-agents-kit";

const service = new AdmissionsService();

/** What the page quotes when approving or marking sent: the stored text's fingerprint. */
async function hashOf(id: string): Promise<string> {
  return enquiryTextHash((await service.get(admin.actor, id)).enquiry);
}
async function approve(id: string, extra: Record<string, unknown> = {}) {
  return service.approve(admin.actor, id, {
    textHash: await hashOf(id),
    ...extra,
  });
}
async function markSent(id: string, note: string) {
  return service.markSent(admin.actor, id, {
    textHash: await hashOf(id),
    note,
  });
}
const registry = new AiAgentRegistryService();
const apps = new ApplicationService();
const studentId = randomUUID();
const FIRST = "Alicia";
const LAST = "Quillfeather";
const student: Actor = {
  kind: "user",
  userId: studentId,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
};
let admin: Awaited<ReturnType<typeof createAdmin>>;
let courseId: string;
const startDate = `${new Date().getUTCFullYear() + 1}-03-02`;

/** A new application for the student; each test gets its own. */
async function newApplication(opts: { withStart: boolean }) {
  const created = await apps.create(student, {
    courseId,
    durationWeeks: 4,
    ...(opts.withStart ? { intendedStartDate: startDate } : {}),
  });
  return created.reference;
}

beforeAll(async () => {
  admin = await createAdmin();
  await db()
    .insert(users)
    .values({
      id: studentId,
      email: `admissions-${studentId}@example.test`,
      role: "student",
      status: "active",
    });
  await db().insert(studentProfiles).values({
    userId: studentId,
    firstName: FIRST,
    lastName: LAST,
    dateOfBirth: "2000-01-01",
    currentEnglishLevel: "C2",
  });
  // A published course a 26-year-old with C2 English and a 4-week stay fits.
  const rows = await db()
    .select()
    .from(courses)
    .where(eq(courses.status, "published"));
  const fits = rows.find(
    (c) =>
      c.minWeeks <= 4 &&
      (c.maxWeeks === null || c.maxWeeks >= 4) &&
      (c.minAge === null || c.minAge <= 26) &&
      (c.maxAge === null || c.maxAge >= 26),
  );
  if (!fits) throw new Error("the seed has no course that fits the test");
  courseId = fits.id;
});

afterAll(async () => {
  await db()
    .delete(applications)
    .where(eq(applications.studentUserId, studentId));
  await db()
    .delete(users)
    .where(inArray(users.id, [studentId]));
  await purgeTestData();
});

async function closeOpen(reference: string) {
  const rows = await service.list(admin.actor);
  for (const r of rows) {
    if (r.applicationReference === reference && r.enquiry.status !== "closed") {
      await service.close(admin.actor, r.enquiry.id);
    }
  }
}

describe("who may use it", () => {
  it("is for administrators only", async () => {
    const ref = await newApplication({ withStart: true });
    const created = await service.prepare(admin.actor, {
      applicationReference: ref,
    });
    for (const who of [student, anonymous]) {
      const code = who.kind === "anonymous" ? "unauthenticated" : "forbidden";
      await expectAppError(
        () => service.prepare(who, { applicationReference: ref }),
        code,
      );
      await expectAppError(() => service.list(who), code);
      await expectAppError(() => service.get(who, created.id), code);
      await expectAppError(
        () => service.editDraft(who, created.id, { subject: "x" }),
        code,
      );
      await expectAppError(() => service.approve(who, created.id, {}), code);
      await expectAppError(
        () => service.markSent(who, created.id, { note: "x" }),
        code,
      );
      await expectAppError(() => service.close(who, created.id), code);
    }
    await closeOpen(ref);
  });

  it("has no way to send anything", async () => {
    const detail = await registry.get(admin.actor, "admissions");
    expect(detail.permittedTools).toEqual([
      "application.read",
      "catalogue.read",
      "message.draft",
      "ticket.escalate",
    ]);
    expect(detail.permittedTools).not.toContain("message.send_college");
    expect(detail.permittedTools).not.toContain("customer_record.modify");
    const methods = Object.getOwnPropertyNames(AdmissionsService.prototype);
    expect(methods.filter((m) => /^send|email|deliver/i.test(m))).toEqual([]);
  });
});

describe("preparing a draft", () => {
  it("writes a draft from catalogue facts, flags nothing when all is held, and records a run", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    expect(e.reference).toMatch(/^ENQ-[A-Z0-9]{8}$/);
    expect(e).toMatchObject({ status: "drafted", flags: [] });
    expect(e.body).toContain(startDate);
    expect(e.body).toContain("[student name: staff to add]");
    // No personal detail in the draft or in anything the Control Room stores.
    expect(e.body).not.toContain(FIRST);
    expect(e.body).not.toContain(LAST);
    expect(e.body).not.toContain("2000-01-01");

    const agent = await registry.get(admin.actor, "admissions");
    expect(agent.implementationStatus).toBe("connected");
    const [row] = await db()
      .select({ id: aiAgents.id })
      .from(aiAgents)
      .where(eq(aiAgents.key, "admissions"));
    const stored = await storedTextFor(row.id);
    expect(stored).not.toContain(FIRST);
    expect(stored).not.toContain(LAST);
    expect(stored).not.toContain("Dear Admissions Team");
    await closeOpen(ref);
  });

  it("flags what is missing and tells staff, instead of guessing", async () => {
    const ref = await newApplication({ withStart: false });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    expect(e.status).toBe("needs_info");
    expect(e.flags).toContain("start_date_missing");
    expect(e.body).toContain("Requested start: not yet decided");
    const kinds = (await service.get(admin.actor, e.id)).events.map(
      (x) => x.event.kind,
    );
    expect(kinds).toEqual(expect.arrayContaining(["prepared", "escalated"]));
    await closeOpen(ref);
  });

  it("allows one open enquiry per application", async () => {
    const ref = await newApplication({ withStart: true });
    await service.prepare(admin.actor, { applicationReference: ref });
    await expectAppError(
      () => service.prepare(admin.actor, { applicationReference: ref }),
      "conflict",
    );
    await closeOpen(ref);
    const again = await service.prepare(admin.actor, {
      applicationReference: ref,
    });
    expect(again.status).toBe("drafted");
    await closeOpen(ref);
  });

  it("says not found for an application that does not exist", async () => {
    await expectAppError(
      () =>
        service.prepare(admin.actor, { applicationReference: "BK-NOPE0000" }),
      "not_found",
    );
    await expectAppError(
      () =>
        service.prepare(admin.actor, { applicationReference: "x", extra: 1 }),
      "validation_failed",
    );
  });

  it("refuses while the agent is paused, and creates nothing", async () => {
    const ref = await newApplication({ withStart: true });
    await registry.control(admin.actor, "admissions", { action: "pause" });
    try {
      await expectAppError(
        () => service.prepare(admin.actor, { applicationReference: ref }),
        "conflict",
      );
      const rows = await service.list(admin.actor);
      expect(rows.some((r) => r.applicationReference === ref)).toBe(false);
    } finally {
      await registry.control(admin.actor, "admissions", { action: "resume" });
    }
  });
});

describe("staff review and approval", () => {
  it("will not approve a draft that still has a placeholder", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    await expectAppError(() => approve(e.id), "conflict");
    await closeOpen(ref);
  });

  it("approves the text as it stands, naming the approver", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    const filled = e.body
      .replace("[student name: staff to add]", "the student")
      .replace("[your name: staff to add]", "Sara");
    await service.editDraft(admin.actor, e.id, { body: filled });
    const approved = await approve(e.id);
    expect(approved).toMatchObject({
      status: "approved",
      approvedByUserId: admin.userId,
    });
    expect(approved.approvedAt).not.toBeNull();
    await closeOpen(ref);
  });

  it("will not approve with open flags unless staff write why that is fine", async () => {
    const ref = await newApplication({ withStart: false });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    const filled = e.body
      .replace("[student name: staff to add]", "the student")
      .replace("[your name: staff to add]", "Sara");
    await service.editDraft(admin.actor, e.id, { body: filled });
    await expectAppError(() => approve(e.id), "conflict");
    const ok = await approve(e.id, {
      acknowledgement: "The student will confirm the start date by phone.",
    });
    expect(ok.status).toBe("approved");
    expect(ok.acknowledgementNote).toMatch(/confirm the start date/);
    await closeOpen(ref);
  });

  it("withdraws the approval when the approved text is edited", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    const filled = e.body
      .replace("[student name: staff to add]", "the student")
      .replace("[your name: staff to add]", "Sara");
    await service.editDraft(admin.actor, e.id, { body: filled });
    await approve(e.id);
    const edited = await service.editDraft(admin.actor, e.id, {
      body: `${filled}\nP.S. Thank you.`,
    });
    expect(edited).toMatchObject({
      status: "drafted",
      approvedAt: null,
      approvedByUserId: null,
    });
    const kinds = (await service.get(admin.actor, e.id)).events.map(
      (x) => x.event.kind,
    );
    expect(kinds).toContain("approval_withdrawn");
    await closeOpen(ref);
  });

  it("only lets an approved enquiry be marked sent, and only a sent one get a response", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    await expectAppError(() => markSent(e.id, "emailed"), "conflict");
    const filled = e.body
      .replace("[student name: staff to add]", "the student")
      .replace("[your name: staff to add]", "Sara");
    await service.editDraft(admin.actor, e.id, { body: filled });
    await approve(e.id);
    await expectAppError(
      () => service.recordResponse(admin.actor, e.id, { note: "yes" }),
      "conflict",
    );
    const sent = await markSent(
      e.id,
      "Emailed to the admissions office by Sara.",
    );
    expect(sent.status).toBe("sent");
    expect(sent.sentAt).not.toBeNull();
    // Once sent, the text can no longer be edited.
    await expectAppError(
      () => service.editDraft(admin.actor, e.id, { body: "changed" }),
      "conflict",
    );
    const answered = await service.recordResponse(admin.actor, e.id, {
      note: "They will reply within five working days.",
    });
    expect(answered).toMatchObject({ status: "response_received" });
    expect(answered.responseNote).toMatch(/five working days/);
    const closed = await service.close(admin.actor, e.id);
    expect(closed.status).toBe("closed");
    await expectAppError(() => service.close(admin.actor, e.id), "conflict");
  });
});

describe("recheck", () => {
  it("refreshes the flags and leaves the text staff wrote alone", async () => {
    const ref = await newApplication({ withStart: false });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    expect(e.flags).toContain("start_date_missing");
    const edited = await service.editDraft(admin.actor, e.id, {
      body: `${e.body}\nStaff note: edited.`,
    });
    await db()
      .update(applications)
      .set({ intendedStartDate: startDate })
      .where(eq(applications.reference, ref));
    const rechecked = await service.recheck(admin.actor, e.id);
    // The start date is held now, but the text still says "not yet decided":
    // the flags say so, and the text staff wrote is left exactly as it was.
    expect(rechecked.flags).not.toContain("start_date_missing");
    expect(rechecked.flags).toContain("draft_out_of_date");
    expect(rechecked.status).toBe("needs_info");
    expect(rechecked.body).toBe(edited.body);
    await closeOpen(ref);
  });
});

describe("rules the database enforces", () => {
  it("freezes the text of an approved enquiry whatever the code does", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    const filled = e.body
      .replace("[student name: staff to add]", "the student")
      .replace("[your name: staff to add]", "Sara");
    await service.editDraft(admin.actor, e.id, { body: filled });
    await approve(e.id);
    await expectDbRefusal(
      () =>
        db()
          .update(admissionsEnquiries)
          .set({ body: "Something else was sent." })
          .where(eq(admissionsEnquiries.id, e.id)),
      "an approved enquiry cannot be edited",
    );
    await closeOpen(ref);
  });

  it("refuses 'approved' with no approval time, and 'sent' with no note", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    await expectDbRefusal(
      () =>
        db()
          .update(admissionsEnquiries)
          .set({ status: "approved" })
          .where(eq(admissionsEnquiries.id, e.id)),
      "admissions_enquiries_approved_has_time",
    );
    await expectDbRefusal(
      () =>
        db()
          .update(admissionsEnquiries)
          .set({ status: "sent", approvedAt: new Date() })
          .where(eq(admissionsEnquiries.id, e.id)),
      "admissions_enquiries_sent_has_time_and_note",
    );
    await closeOpen(ref);
  });

  it("keeps the history: an event cannot be rewritten", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    await expectDbRefusal(
      () =>
        db()
          .update(admissionsEvents)
          .set({ summary: "rewritten" })
          .where(eq(admissionsEvents.enquiryId, e.id)),
      "admissions_events is history",
    );
    await closeOpen(ref);
  });

  it("lets a staff account that acted be deleted, and keeps the history", async () => {
    const other = await createAdmin();
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(other.actor, { applicationReference: ref });
    await db().delete(users).where(eq(users.id, other.userId));
    const events = await db()
      .select()
      .from(admissionsEvents)
      .where(eq(admissionsEvents.enquiryId, e.id));
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((x) => x.actorUserId === null)).toBe(true);
    await closeOpen(ref);
  });

  it("removes enquiries and history with the application", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    await db().delete(applications).where(eq(applications.reference, ref));
    expect(
      await db()
        .select()
        .from(admissionsEnquiries)
        .where(eq(admissionsEnquiries.id, e.id)),
    ).toEqual([]);
  });
});

/** Fill both placeholders so a draft can be approved. */
async function completed(ref: string) {
  const e = await service.prepare(admin.actor, { applicationReference: ref });
  const filled = e.body
    .replace("[student name: staff to add]", "the student")
    .replace("[your name: staff to add]", "Sara");
  return service.editDraft(admin.actor, e.id, { body: filled });
}

describe("approval is bound to the text that was read", () => {
  it("refuses an approval quoting a text that has since changed", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await completed(ref);
    const seenByA = await hashOf(e.id);
    // Another member of staff edits before A clicks Approve.
    await service.editDraft(admin.actor, e.id, {
      body: `${e.body}\nP.S. Added by B.`,
    });
    await expectAppError(
      () => service.approve(admin.actor, e.id, { textHash: seenByA }),
      "conflict",
    );
    const ok = await approve(e.id);
    expect(ok.status).toBe("approved");
    await closeOpen(ref);
  });

  it("refuses 'sent' for a text that was withdrawn, edited and approved again", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await completed(ref);
    await approve(e.id);
    const copiedByA = await hashOf(e.id);
    await service.editDraft(admin.actor, e.id, {
      body: `${e.body}\nChanged by B.`,
    });
    await approve(e.id);
    await expectAppError(
      () =>
        service.markSent(admin.actor, e.id, {
          textHash: copiedByA,
          note: "Emailed.",
        }),
      "conflict",
    );
    await expectAppError(
      () => service.approve(admin.actor, e.id, { note: "x" }),
      "validation_failed",
    );
    await closeOpen(ref);
  });

  it("will not approve with a 'staff to add' mark left, however it was typed", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await completed(ref);
    for (const mark of [
      "[name: Staff  to   ADD]",
      "staff to add",
      "[staff\nto add",
    ]) {
      await service.editDraft(admin.actor, e.id, {
        body: `${e.body}\n${mark}`,
      });
      await expectAppError(() => approve(e.id), "conflict");
    }
    await closeOpen(ref);
  });
});

describe("facts that move after the draft was written", () => {
  it("flags a draft whose dates no longer match the application, and asks why before approving", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await completed(ref);
    await db()
      .update(applications)
      .set({ intendedStartDate: `${new Date().getUTCFullYear() + 2}-06-01` })
      .where(eq(applications.reference, ref));
    await expectAppError(() => approve(e.id), "conflict");
    const rechecked = await service.recheck(admin.actor, e.id);
    expect(rechecked.flags).toContain("draft_out_of_date");
    expect(rechecked.status).toBe("needs_info");
    const ok = await approve(e.id, {
      acknowledgement: "The start date in the text is being updated by phone.",
    });
    expect(ok.status).toBe("approved");
    await closeOpen(ref);
  });

  it("refuses 'sent' if the application was withdrawn after approval", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await completed(ref);
    await approve(e.id);
    await db()
      .update(applications)
      .set({ status: "withdrawn" })
      .where(eq(applications.reference, ref));
    await expectAppError(() => markSent(e.id, "Emailed."), "conflict");
    await closeOpen(ref);
  });
});

describe("what can be typed into a draft", () => {
  it("keeps the subject to one line and refuses invisible or control characters", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await completed(ref);
    for (const subject of [
      "Line one\nBcc: someone@example.test",
      "A\rB",
      "A\u0000B",
      "A‮B",
    ]) {
      await expectAppError(
        () => service.editDraft(admin.actor, e.id, { subject }),
        "validation_failed",
      );
    }
    await expectAppError(
      () => service.editDraft(admin.actor, e.id, { body: "Hello‮evil" }),
      "validation_failed",
    );
    await expectAppError(
      () => service.editDraft(admin.actor, e.id, { body: "a\u0000b" }),
      "validation_failed",
    );
    // Ordinary line breaks in the message are fine.
    await service.editDraft(admin.actor, e.id, {
      body: "Line one\n\nLine two",
    });
    await closeOpen(ref);
  });

  it("is also enforced by the database", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await service.prepare(admin.actor, { applicationReference: ref });
    await expectDbRefusal(
      () =>
        db()
          .update(admissionsEnquiries)
          .set({ subject: "Line one\nBcc: x@example.test" })
          .where(eq(admissionsEnquiries.id, e.id)),
      "admissions_enquiries_subject_one_line",
    );
    await closeOpen(ref);
  });
});

describe("the freeze cannot be walked around in one statement", () => {
  it("refuses changing the text and the approval time together", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await completed(ref);
    await approve(e.id);
    await expectDbRefusal(
      () =>
        db()
          .update(admissionsEnquiries)
          .set({ body: "Rewritten.", approvedAt: new Date() })
          .where(eq(admissionsEnquiries.id, e.id)),
      "an approved enquiry cannot be edited",
    );
    await closeOpen(ref);
  });

  it("never lets what was sent be rewritten, even by closing and clearing the approval", async () => {
    const ref = await newApplication({ withStart: true });
    const e = await completed(ref);
    await approve(e.id);
    await markSent(e.id, "Emailed.");
    await expectDbRefusal(
      () =>
        db()
          .update(admissionsEnquiries)
          .set({ status: "closed", approvedAt: null, body: "Rewritten." })
          .where(eq(admissionsEnquiries.id, e.id)),
      "a sent enquiry cannot be edited",
    );
    await expectDbRefusal(
      () =>
        db()
          .update(admissionsEnquiries)
          .set({ status: "closed", approvedAt: null })
          .where(eq(admissionsEnquiries.id, e.id)),
      "admissions_enquiries_sent_has_approval",
    );
    await closeOpen(ref);
  });
});

describe("two staff preparing the same application at once", () => {
  it("makes one enquiry and tells the other it is already open", async () => {
    const ref = await newApplication({ withStart: true });
    const results = await Promise.allSettled([
      service.prepare(admin.actor, { applicationReference: ref }),
      service.prepare(admin.actor, { applicationReference: ref }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as
      PromiseRejectedResult | undefined;
    expect(rejected?.reason).toMatchObject({ code: "conflict" });
    const rows = (await service.list(admin.actor)).filter(
      (r) => r.applicationReference === ref,
    );
    expect(rows).toHaveLength(1);
    await closeOpen(ref);
  });
});
