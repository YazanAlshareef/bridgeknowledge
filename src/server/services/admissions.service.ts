import { createHash, randomBytes } from "node:crypto";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import { type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  admissionsEnquiries,
  admissionsEvents,
  applications,
  courses,
  schools,
  studentProfiles,
  users,
} from "@/server/db/schema";
import {
  ENQUIRY_LIMITS as L,
  ENQUIRY_STATUSES,
  buildDraft,
  canTransitionEnquiry,
  enquiryFlags,
  hasPlaceholder,
  type EnquiryFacts,
  type EnquiryFlag,
} from "@/server/domain/admissions";
import { AppError, conflict, notFound } from "@/server/errors";

import { assertUuid, parseOrFail } from "./ai-agent-shared";
import { beginTask, executions, runtimeActor } from "./ai-agent-inprocess";
import { ApplicationService } from "./application.service";

/**
 * The Admissions agent, drafts for staff review only (D-0040).
 *
 * Staff name an application; the agent reads it and the published catalogue,
 * finds what is missing or conflicting, and writes a plain English enquiry to
 * the college as a DRAFT. A member of staff edits and approves it. The platform
 * sends NOTHING: there is no email provider and no verified college contact in
 * the database. "Sent" and "response" are what staff tell us, in their words.
 *
 * The agent has no send tool and no way to write a college's answer, so it
 * cannot invent an admissions requirement, an availability or an outcome.
 */

const AGENT_KEY = "admissions";
const runtime = runtimeActor(AGENT_KEY);

/** No control characters (a line break in a subject becomes a mail header), no bidi overrides, no zero-width marks. */
const INVISIBLE = /[​-‏‪-‮⁦-⁩﻿]/u;
const CONTROL_NOT_LINE = /(?![\t\n\r])\p{Cc}/u;
const subjectText = z
  .string()
  .trim()
  .min(1)
  .max(L.subject)
  .refine(
    (v) => !/\p{Cc}/u.test(v) && !INVISIBLE.test(v),
    "The subject must be one plain line.",
  );
const bodyText = z
  .string()
  .trim()
  .min(1)
  .max(L.body)
  .refine(
    (v) => !CONTROL_NOT_LINE.test(v) && !INVISIBLE.test(v),
    "The message contains characters that cannot be shown.",
  );
const hash = z.string().regex(/^[0-9a-f]{64}$/, "Missing text version.");

const prepareSchema = z
  .object({ applicationReference: z.string().trim().min(3).max(40) })
  .strict();
const editSchema = z
  .object({
    subject: subjectText.optional(),
    body: bodyText.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field.");
const approveSchema = z
  .object({
    textHash: hash,
    acknowledgement: z.string().trim().min(1).max(L.note).optional(),
  })
  .strict();
const sentSchema = z
  .object({ textHash: hash, note: z.string().trim().min(1).max(L.note) })
  .strict();
const noteSchema = z
  .object({ note: z.string().trim().min(1).max(L.note) })
  .strict();

export type Enquiry = typeof admissionsEnquiries.$inferSelect;

/**
 * A fingerprint of the exact text. Approve and mark-sent must quote the one the
 * person saw, so a draft that changed underneath them is refused, not approved.
 */
export function enquiryTextHash(e: { subject: string; body: string }): string {
  return createHash("sha256")
    .update(`${e.subject}\u0000${e.body}`)
    .digest("hex");
}

const applicationsService = new ApplicationService();

function newReference(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
  const bytes = randomBytes(8);
  return `ENQ-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}`;
}

/** Postgres unique violation on the one-open-enquiry index. */
function isOneOpenViolation(error: unknown): boolean {
  const cause = (
    error as { cause?: { code?: string; constraint_name?: string } }
  ).cause;
  return (
    cause?.code === "23505" &&
    (cause.constraint_name ?? "").includes("one_open")
  );
}

type Tx = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

export class AdmissionsService {
  /** The catalogue half of the facts, given an application already read. */
  private async catalogueFacts(
    app: Awaited<ReturnType<ApplicationService["getById"]>>,
    applicationId: string,
  ): Promise<{ facts: EnquiryFacts; schoolId: string; courseId: string }> {
    const [row] = await db()
      .select({
        schoolId: schools.id,
        courseId: courses.id,
        schoolStatus: schools.status,
        courseStatus: courses.status,
        minWeeks: courses.minWeeks,
        maxWeeks: courses.maxWeeks,
        minAge: courses.minAge,
        maxAge: courses.maxAge,
        minEnglishLevel: courses.minEnglishLevel,
        dateOfBirth: studentProfiles.dateOfBirth,
        englishLevel: studentProfiles.currentEnglishLevel,
      })
      .from(applications)
      .innerJoin(schools, eq(schools.id, applications.schoolId))
      .innerJoin(courses, eq(courses.id, applications.courseId))
      .leftJoin(
        studentProfiles,
        eq(studentProfiles.userId, applications.studentUserId),
      )
      .where(eq(applications.id, applicationId));
    if (!row) throw notFound("Application not found.");
    const facts: EnquiryFacts = {
      reference: app.reference,
      applicationStatus: app.status,
      schoolName: app.school.name,
      cityName: app.city.nameEn,
      countryName: app.country.nameEn,
      schoolPublished: row.schoolStatus === "published",
      courseName: app.course.name,
      coursePublished: row.courseStatus === "published",
      minWeeks: row.minWeeks,
      maxWeeks: row.maxWeeks,
      minAge: row.minAge,
      maxAge: row.maxAge,
      minEnglishLevel: row.minEnglishLevel,
      durationWeeks: app.durationWeeks,
      intendedStartDate: app.intendedStartDate,
      studentDateOfBirth: row.dateOfBirth,
      studentEnglishLevel: row.englishLevel,
      today: new Date().toISOString().slice(0, 10),
    };
    return { facts, schoolId: row.schoolId, courseId: row.courseId };
  }

  /** Facts for the agent's run, read through its recorded tools. */
  private async gather(
    actor: Actor,
    executionId: string,
    applicationId: string,
  ) {
    const app = await executions.runTool(
      runtime,
      executionId,
      {
        toolKey: "application.read",
        integration: "catalogue",
        summary: "Read the application",
      },
      () => applicationsService.getById(actor, applicationId),
    );
    return executions.runTool(
      runtime,
      executionId,
      {
        toolKey: "catalogue.read",
        integration: "catalogue",
        summary: "Read the published course and school",
      },
      () => this.catalogueFacts(app, applicationId),
    );
  }

  /** The same facts as they are now, for a staff step. Not an agent run, so not recorded as one. */
  private async currentFacts(actor: Actor, applicationId: string) {
    const app = await applicationsService.getById(actor, applicationId);
    return (await this.catalogueFacts(app, applicationId)).facts;
  }

  /** Start a recorded run; a paused or disabled agent refuses, and says so. */
  private async begin(description: string, inputSummary: string) {
    const taken = await beginTask({
      agentKey: AGENT_KEY,
      runtimeLabel: "web app, in-process (drafts for staff only)",
      description,
      intendedOutcome:
        "A draft enquiry to a college, with anything missing or conflicting flagged for staff",
      inputSummary,
      firstStep: "Reading the application",
    });
    if (!taken.ok) {
      throw conflict(
        taken.reason === "paused"
          ? "The Admissions agent is paused. Resume it in the Control Room."
          : "The Admissions agent is not taking tasks. It is disabled, or the agents are switched off (AI_AGENTS_ENABLED).",
        { reason: taken.reason },
      );
    }
    return taken.executionId;
  }

  /** A fixed message: a database error's text can carry the draft it failed to store. */
  private async fail(executionId: string, error: unknown): Promise<void> {
    const reason =
      error instanceof AppError ? error.publicMessage : "an unexpected error";
    await executions
      .fail(runtime, executionId, {
        error: `The admissions agent could not finish: ${reason}`.slice(0, 900),
      })
      .catch(() => undefined);
  }

  private async event(
    enquiryId: string,
    actorUserId: string | null,
    kind: string,
    summary: string,
  ): Promise<void> {
    await db()
      .insert(admissionsEvents)
      .values({ enquiryId, actorUserId, kind, summary });
  }

  private async lock(tx: Tx, id: string) {
    const [current] = await tx
      .select()
      .from(admissionsEnquiries)
      .where(eq(admissionsEnquiries.id, id))
      .for("update");
    if (!current) throw notFound("Enquiry not found.");
    return current;
  }

  private async read(id: string): Promise<Enquiry> {
    const [current] = await db()
      .select()
      .from(admissionsEnquiries)
      .where(eq(admissionsEnquiries.id, id));
    if (!current) throw notFound("Enquiry not found.");
    return current;
  }

  async prepare(actor: Actor, params: unknown): Promise<Enquiry> {
    const admin = requireAgentAdmin(actor);
    const input = parseOrFail(prepareSchema, params, "Invalid request.");
    const [app] = await db()
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.reference, input.applicationReference));
    if (!app) throw notFound("Application not found.");

    const [open] = await db()
      .select({ reference: admissionsEnquiries.reference })
      .from(admissionsEnquiries)
      .where(
        and(
          eq(admissionsEnquiries.applicationId, app.id),
          sql`${admissionsEnquiries.status} <> 'closed'`,
        ),
      );
    if (open) {
      throw conflict(
        `${open.reference} is already open for this application. Close it first.`,
        { reference: open.reference },
      );
    }

    const executionId = await this.begin(
      "Prepare an admissions enquiry",
      `application ${input.applicationReference}`,
    );
    try {
      const { facts, schoolId, courseId } = await this.gather(
        actor,
        executionId,
        app.id,
      );
      const draft = await executions.runTool(
        runtime,
        executionId,
        { toolKey: "message.draft", summary: "Write the draft enquiry" },
        async () => buildDraft(facts),
      );
      const flags = enquiryFlags(facts, draft.subject, draft.body);

      let row: Enquiry | undefined;
      for (let attempt = 0; attempt < 3 && !row; attempt++) {
        try {
          [row] = await db()
            .insert(admissionsEnquiries)
            .values({
              reference: newReference(),
              applicationId: app.id,
              schoolId,
              courseId,
              status: flags.length > 0 ? "needs_info" : "drafted",
              flags,
              subject: draft.subject,
              body: draft.body,
              createdByUserId: admin.userId,
            })
            .onConflictDoNothing({ target: admissionsEnquiries.reference })
            .returning();
        } catch (error) {
          // Someone prepared it a moment ago: the one-open-enquiry index.
          if (isOneOpenViolation(error))
            throw conflict("An enquiry is already open for this application.");
          throw error;
        }
      }
      if (!row) throw conflict("Could not record the enquiry. Try again.");
      await this.event(
        row.id,
        admin.userId,
        "prepared",
        `Draft prepared, ${flags.length} flag${flags.length === 1 ? "" : "s"}.`,
      );
      const created = row;
      if (flags.length > 0) {
        await executions.runTool(
          runtime,
          executionId,
          { toolKey: "ticket.escalate", summary: "Flag for staff" },
          () =>
            this.event(
              created.id,
              null,
              "escalated",
              `Needs staff: ${flags.join(", ")}.`,
            ),
        );
      }
      await executions.succeed(runtime, executionId, {
        outputSummary: `Draft ${created.reference}, ${flags.length} flag${flags.length === 1 ? "" : "s"}.`,
      });
      return created;
    } catch (error) {
      await this.fail(executionId, error);
      throw error;
    }
  }

  async list(actor: Actor, status?: string) {
    requireAgentAdmin(actor);
    const filter = parseOrFail(
      z.enum(ENQUIRY_STATUSES).optional(),
      status,
      "Invalid status filter.",
    );
    return db()
      .select({
        enquiry: admissionsEnquiries,
        applicationReference: applications.reference,
        schoolName: schools.name,
        courseName: courses.name,
      })
      .from(admissionsEnquiries)
      .innerJoin(
        applications,
        eq(applications.id, admissionsEnquiries.applicationId),
      )
      .innerJoin(schools, eq(schools.id, admissionsEnquiries.schoolId))
      .innerJoin(courses, eq(courses.id, admissionsEnquiries.courseId))
      .where(filter ? eq(admissionsEnquiries.status, filter) : undefined)
      .orderBy(
        // What needs a person first; a recorded reply sits with sent, not with history.
        sql`CASE ${admissionsEnquiries.status} WHEN 'needs_info' THEN 0 WHEN 'drafted' THEN 1 WHEN 'approved' THEN 2 WHEN 'sent' THEN 3 WHEN 'response_received' THEN 3 ELSE 4 END`,
        asc(admissionsEnquiries.createdAt),
      )
      .limit(200);
  }

  async get(actor: Actor, id: string) {
    requireAgentAdmin(actor);
    assertUuid(id, "Enquiry");
    const enquiry = await this.read(id);
    const events = await db()
      .select({ event: admissionsEvents, actorEmail: users.email })
      .from(admissionsEvents)
      .leftJoin(users, eq(users.id, admissionsEvents.actorUserId))
      .where(eq(admissionsEvents.enquiryId, id))
      .orderBy(desc(admissionsEvents.createdAt));
    return { enquiry, events };
  }

  /** Re-read the facts and refresh the flags. Never touches the text staff edited. */
  async recheck(actor: Actor, id: string): Promise<Enquiry> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Enquiry");
    const current = await this.read(id);
    if (current.status !== "needs_info" && current.status !== "drafted") {
      throw conflict(`A ${current.status} enquiry cannot be rechecked.`);
    }
    const executionId = await this.begin(
      "Recheck an admissions enquiry",
      `enquiry ${current.reference}`,
    );
    try {
      const { facts } = await this.gather(
        actor,
        executionId,
        current.applicationId,
      );
      const row = await db().transaction(async (tx) => {
        const locked = await this.lock(tx, id);
        if (locked.status !== "needs_info" && locked.status !== "drafted") {
          throw conflict(`A ${locked.status} enquiry cannot be rechecked.`);
        }
        // Flags are judged against the text as it is now, under the lock.
        const flags = enquiryFlags(facts, locked.subject, locked.body);
        const [updated] = await tx
          .update(admissionsEnquiries)
          .set({
            flags,
            status: flags.length > 0 ? "needs_info" : "drafted",
            updatedAt: sql`now()`,
          })
          .where(eq(admissionsEnquiries.id, id))
          .returning();
        await tx.insert(admissionsEvents).values({
          enquiryId: id,
          actorUserId: admin.userId,
          kind: "rechecked",
          summary: `Rechecked, ${flags.length} flag${flags.length === 1 ? "" : "s"}.`,
        });
        return updated;
      });
      await executions.succeed(runtime, executionId, {
        outputSummary: `Rechecked ${current.reference}, ${row.flags.length} flags.`,
      });
      return row;
    } catch (error) {
      await this.fail(executionId, error);
      throw error;
    }
  }

  /** Staff edit the text. Editing an approved draft withdraws the approval. */
  async editDraft(actor: Actor, id: string, params: unknown): Promise<Enquiry> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Enquiry");
    const input = parseOrFail(editSchema, params, "Invalid edit.");
    return db().transaction(async (tx) => {
      const current = await this.lock(tx, id);
      if (!["needs_info", "drafted", "approved"].includes(current.status)) {
        throw conflict(`A ${current.status} enquiry can no longer be edited.`);
      }
      const withdrawing = current.status === "approved";
      const [row] = await tx
        .update(admissionsEnquiries)
        .set({
          subject: input.subject ?? current.subject,
          body: input.body ?? current.body,
          ...(withdrawing
            ? {
                status: "drafted" as const,
                approvedAt: null,
                approvedByUserId: null,
                acknowledgementNote: null,
              }
            : {}),
          updatedAt: sql`now()`,
        })
        .where(eq(admissionsEnquiries.id, id))
        .returning();
      if (withdrawing) {
        await tx.insert(admissionsEvents).values({
          enquiryId: id,
          actorUserId: admin.userId,
          kind: "approval_withdrawn",
          summary: "Approval withdrawn because the draft was edited.",
        });
      }
      await tx.insert(admissionsEvents).values({
        enquiryId: id,
        actorUserId: admin.userId,
        kind: "draft_edited",
        summary: "Draft edited.",
      });
      return row;
    });
  }

  /**
   * A named member of staff approves the text they saw, quoted by its
   * fingerprint. Refused while a "staff to add" mark is left, if the text
   * changed since they loaded it, and while flags are open (judged against the
   * facts as they are NOW) unless they write why that is acceptable.
   */
  async approve(actor: Actor, id: string, params: unknown): Promise<Enquiry> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Enquiry");
    const input = parseOrFail(approveSchema, params, "Invalid approval.");
    const facts = await this.currentFacts(
      actor,
      (await this.read(id)).applicationId,
    );
    return db().transaction(async (tx) => {
      const current = await this.lock(tx, id);
      if (!canTransitionEnquiry(current.status, "approved")) {
        throw conflict(`A ${current.status} enquiry cannot be approved.`);
      }
      if (enquiryTextHash(current) !== input.textHash) {
        throw conflict(
          "The text changed since you opened it. Reload and read it again.",
        );
      }
      if (hasPlaceholder(current.body) || hasPlaceholder(current.subject)) {
        throw conflict("Replace every 'staff to add' mark before approving.");
      }
      const flags = enquiryFlags(facts, current.subject, current.body);
      if (flags.length > 0 && !input.acknowledgement) {
        throw conflict(
          "This enquiry has open flags. Write why they are acceptable to approve it anyway.",
          { flags },
        );
      }
      const [row] = await tx
        .update(admissionsEnquiries)
        .set({
          status: "approved",
          flags,
          approvedByUserId: admin.userId,
          approvedAt: sql`now()`,
          acknowledgementNote: flags.length > 0 ? input.acknowledgement : null,
          updatedAt: sql`now()`,
        })
        .where(eq(admissionsEnquiries.id, id))
        .returning();
      await tx.insert(admissionsEvents).values({
        enquiryId: id,
        actorUserId: admin.userId,
        kind: "approved",
        summary:
          flags.length > 0
            ? "Approved with open flags acknowledged."
            : "Approved.",
      });
      return row;
    });
  }

  /**
   * Staff say they sent the approved text themselves, quoting its fingerprint so
   * a draft withdrawn and re-approved in between is refused. The platform sends
   * nothing. Facts that changed for the worse since approval also refuse it.
   */
  async markSent(actor: Actor, id: string, params: unknown): Promise<Enquiry> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Enquiry");
    const input = parseOrFail(sentSchema, params, "Say how it was sent.");
    const facts = await this.currentFacts(
      actor,
      (await this.read(id)).applicationId,
    );
    return db().transaction(async (tx) => {
      const current = await this.lock(tx, id);
      if (current.status !== "approved") {
        throw conflict("Only an approved enquiry can be marked as sent.");
      }
      if (enquiryTextHash(current) !== input.textHash) {
        throw conflict(
          "This is not the text that was approved. Reload and check it.",
        );
      }
      const now = enquiryFlags(facts, current.subject, current.body);
      const worse = now.filter((f: EnquiryFlag) => !current.flags.includes(f));
      if (worse.length > 0) {
        throw conflict(
          "The facts changed after approval. Withdraw the approval and check again.",
          { flags: worse },
        );
      }
      const [row] = await tx
        .update(admissionsEnquiries)
        .set({
          status: "sent",
          sentByUserId: admin.userId,
          sentAt: sql`now()`,
          sentNote: input.note,
          updatedAt: sql`now()`,
        })
        .where(eq(admissionsEnquiries.id, id))
        .returning();
      await tx.insert(admissionsEvents).values({
        enquiryId: id,
        actorUserId: admin.userId,
        kind: "sent",
        summary: "Marked as sent by staff.",
      });
      return row;
    });
  }

  /** What the college said, in staff's words. */
  async recordResponse(
    actor: Actor,
    id: string,
    params: unknown,
  ): Promise<Enquiry> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Enquiry");
    const input = parseOrFail(
      noteSchema,
      params,
      "Write what the college said.",
    );
    return db().transaction(async (tx) => {
      const current = await this.lock(tx, id);
      if (current.status !== "sent") {
        throw conflict("A response can be recorded only after it was sent.");
      }
      const [row] = await tx
        .update(admissionsEnquiries)
        .set({
          status: "response_received",
          responseNote: input.note,
          responseAt: sql`now()`,
          updatedAt: sql`now()`,
        })
        .where(eq(admissionsEnquiries.id, id))
        .returning();
      await tx.insert(admissionsEvents).values({
        enquiryId: id,
        actorUserId: admin.userId,
        kind: "response_recorded",
        summary: "College response recorded by staff.",
      });
      return row;
    });
  }

  async close(actor: Actor, id: string): Promise<Enquiry> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Enquiry");
    return db().transaction(async (tx) => {
      const current = await this.lock(tx, id);
      if (!canTransitionEnquiry(current.status, "closed")) {
        throw conflict("This enquiry is already closed.");
      }
      const [row] = await tx
        .update(admissionsEnquiries)
        .set({ status: "closed", updatedAt: sql`now()` })
        .where(eq(admissionsEnquiries.id, id))
        .returning();
      await tx.insert(admissionsEvents).values({
        enquiryId: id,
        actorUserId: admin.userId,
        kind: "closed",
        summary: "Closed.",
      });
      return row;
    });
  }
}
