import { randomBytes } from "node:crypto";

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import { requireUser, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { complaintEvents, complaints, users } from "@/server/db/schema";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_LIMITS as L,
  COMPLAINT_SEVERITIES,
  COMPLAINT_STATUSES,
  canTransitionComplaint,
  draftReply,
  triageComplaint,
} from "@/server/domain/complaints";
import { AppError, conflict, notFound } from "@/server/errors";
import { consumeAttempt, type RateLimit } from "@/server/security/rate-limit";
import { redactSummary } from "@/server/security/redact";

import { assertUuid, parseOrFail } from "./ai-agent-shared";
import { beginTask, executions, runtimeActor } from "./ai-agent-inprocess";
import { ApplicationService } from "./application.service";
import { KnowledgeService } from "./knowledge.service";

/**
 * Complaints Resolution agent, website text only (D-0039).
 *
 * A signed-in person files a complaint about themselves. The agent classifies it
 * with fixed rules, looks for a verified policy article, escalates the serious
 * ones to staff and prepares a DRAFT reply that only staff can see. It sends
 * nothing and has no refund or messaging tool: the person sees only what a staff
 * member writes in the resolution note.
 *
 * If the agent is paused or disabled the complaint is still recorded (a person
 * must always be able to complain); it just has no draft and no execution.
 */

const AGENT_KEY = "complaints";
const runtime = runtimeActor(AGENT_KEY);

const FILE_LIMIT: RateLimit = {
  limit: 3,
  windowMs: 10 * 60 * 1000,
  message: "Too many complaints. Wait a few minutes.",
};

const fileSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(10)
      .max(L.message)
      // A NUL or other control character would pass here and fail in the
      // database as a 500; refuse it cleanly (tab and line breaks are fine).
      .refine((v) => !/(?![\t\n\r])\p{Cc}/u.test(v), "Invalid characters."),
    applicationId: z.uuid().optional(),
    locale: z.enum(["en", "ar"]).default("en"),
  })
  .strict();

const updateSchema = z
  .object({
    status: z.enum(COMPLAINT_STATUSES).optional(),
    // Staff can correct what the keyword rules got wrong (D-0039).
    severity: z.enum(COMPLAINT_SEVERITIES).optional(),
    category: z.enum(COMPLAINT_CATEGORIES).optional(),
    resolutionNote: z.string().trim().min(1).max(L.note).optional(),
    draftReply: z.string().trim().min(1).max(L.draft).optional(),
    assignToMe: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Send at least one field.");

export type Complaint = typeof complaints.$inferSelect;

/** What the person who filed it may see. No severity, flags, draft or staff ids. */
export type MyComplaint = Pick<
  Complaint,
  | "id"
  | "reference"
  | "subject"
  | "message"
  | "locale"
  | "status"
  | "resolutionNote"
  | "applicationId"
  | "createdAt"
  | "updatedAt"
  | "resolvedAt"
>;

const applications = new ApplicationService();
const knowledge = new KnowledgeService();

function newReference(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
  const bytes = randomBytes(8);
  return `CMP-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}`;
}

export class ComplaintService {
  async file(actor: Actor, params: unknown): Promise<MyComplaint> {
    const user = requireUser(actor);
    const input = parseOrFail(fileSchema, params, "Invalid complaint.");
    await consumeAttempt(`complaint:${user.userId}`, FILE_LIMIT);

    if (input.applicationId) {
      // A missing application and someone else's both come back as not found.
      await applications.getById(actor, input.applicationId);
    }
    const message = redactSummary(input.message, L.message)!;
    const subject = redactSummary(message.split("\n")[0], L.subject)!;
    const triage = triageComplaint(message);

    let row: Complaint | undefined;
    for (let attempt = 0; attempt < 3 && !row; attempt++) {
      [row] = await db()
        .insert(complaints)
        .values({
          reference: newReference(),
          userId: user.userId,
          applicationId: input.applicationId ?? null,
          subject,
          message,
          locale: input.locale,
          category: triage.category,
          severity: triage.severity,
          flags: triage.flags,
          escalated: triage.escalate,
          // Always "new": a status of "triaged" at filing would tell the author
          // their complaint was ranked serious. Staff move it on.
          status: "new",
        })
        .onConflictDoNothing({ target: complaints.reference })
        .returning();
    }
    if (!row) throw conflict("Could not record the complaint. Try again.");
    await this.event(row.id, null, "filed", `Filed, ${triage.category}.`);

    const recorded = row;
    // The complaint is already recorded: an agent failure must not turn into a
    // 500 that makes the person file it again.
    const final = await this.runAgent(recorded, triage).catch(() => recorded);
    return this.forAuthor(actor, final);
  }

  /** The agent's part. A refusal or a failure leaves the complaint recorded. */
  private async runAgent(
    row: Complaint,
    triage: ReturnType<typeof triageComplaint>,
  ): Promise<Complaint> {
    const taken = await beginTask({
      agentKey: AGENT_KEY,
      runtimeLabel: "web app, in-process (website text only)",
      description: "Triage a complaint",
      intendedOutcome:
        "A classified complaint, escalated if serious, with a draft reply for staff",
      inputSummary: `complaint ${row.reference}, message length ${row.message.length}`,
      firstStep: "Classifying the complaint",
    });
    if (!taken.ok) return row;
    const { executionId } = taken;

    try {
      await executions.runTool(
        runtime,
        executionId,
        { toolKey: "complaint.triage", summary: "Classify by fixed rules" },
        async () => triage,
      );
      const policy = await executions.runTool(
        runtime,
        executionId,
        {
          toolKey: "knowledge.search",
          integration: "knowledge-base",
          summary: "Look for a verified policy article",
        },
        () => knowledge.search(`${row.category} complaint policy`),
      );
      if (triage.escalate) {
        await executions.runTool(
          runtime,
          executionId,
          { toolKey: "ticket.escalate", summary: "Escalate to staff" },
          () =>
            this.event(
              row.id,
              null,
              "escalated",
              `Escalated, ${triage.severity}.`,
            ),
        );
      }
      const draft = draftReply(
        triage,
        row.locale === "ar" ? "ar" : "en",
        policy[0]?.title ?? null,
      );
      const [updated] = await db()
        .update(complaints)
        .set({ draftReply: draft, updatedAt: sql`now()` })
        .where(eq(complaints.id, row.id))
        .returning();
      await this.event(row.id, null, "draft_prepared", "Draft reply prepared.");
      await executions.succeed(runtime, executionId, {
        outputSummary: `${triage.category}, ${triage.severity}${triage.escalate ? ", escalated" : ""}.`,
      });
      return updated ?? row;
    } catch (error) {
      await executions
        .fail(runtime, executionId, {
          error:
            `The complaints agent could not finish: ${error instanceof Error ? error.message : "unknown error"}`.slice(
              0,
              900,
            ),
        })
        .catch(() => undefined);
      return row;
    }
  }

  private async event(
    complaintId: string,
    actorUserId: string | null,
    kind: string,
    summary: string,
  ): Promise<void> {
    await db()
      .insert(complaintEvents)
      .values({ complaintId, actorUserId, kind, summary });
  }

  async listMine(actor: Actor): Promise<MyComplaint[]> {
    const user = requireUser(actor);
    const rows = await db()
      .select()
      .from(complaints)
      .where(eq(complaints.userId, user.userId))
      .orderBy(desc(complaints.createdAt))
      .limit(50);
    return Promise.all(rows.map((r) => this.forAuthor(actor, r)));
  }

  async getMine(actor: Actor, id: string): Promise<MyComplaint> {
    const user = requireUser(actor);
    assertUuid(id, "Complaint");
    const [row] = await db()
      .select()
      .from(complaints)
      .where(and(eq(complaints.id, id), eq(complaints.userId, user.userId)));
    // Someone else's complaint is "not found", never "forbidden".
    if (!row) throw notFound("Complaint not found.");
    return this.forAuthor(actor, row);
  }

  /** As for support cases: lose access to the application, lose the staff reply. */
  private async forAuthor(actor: Actor, row: Complaint): Promise<MyComplaint> {
    const mine: MyComplaint = {
      id: row.id,
      reference: row.reference,
      subject: row.subject,
      message: row.message,
      locale: row.locale,
      status: row.status,
      resolutionNote: row.resolutionNote,
      applicationId: row.applicationId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      resolvedAt: row.resolvedAt,
    };
    if (!row.applicationId) return mine;
    try {
      await applications.getById(actor, row.applicationId);
      return mine;
    } catch (error) {
      if (
        error instanceof AppError &&
        (error.code === "not_found" || error.code === "forbidden")
      ) {
        return { ...mine, resolutionNote: null, applicationId: null };
      }
      throw error;
    }
  }

  // --- staff -----------------------------------------------------------

  async listAll(actor: Actor, status?: string) {
    requireAgentAdmin(actor);
    const filter = parseOrFail(
      z.enum(COMPLAINT_STATUSES).optional(),
      status,
      "Invalid status filter.",
    );
    return db()
      .select({
        complaint: complaints,
        email: users.email,
        // Computed by the database so a page does not need the clock.
        ageDays: sql<number>`floor(extract(epoch from (now() - ${complaints.createdAt})) / 86400)::int`,
      })
      .from(complaints)
      .innerJoin(users, eq(users.id, complaints.userId))
      .where(filter ? eq(complaints.status, filter) : undefined)
      .orderBy(
        // Open complaints before finished ones, so history cannot push a new
        // complaint past the row limit.
        sql`CASE WHEN ${complaints.status} IN ('resolved','closed') THEN 1 ELSE 0 END`,
        // urgent first, then high, medium, low; oldest first within a level.
        sql`CASE ${complaints.severity} WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END`,
        asc(complaints.createdAt),
      )
      .limit(200);
  }

  /** Open complaints ranked high or urgent, or still unopened after two days: what a person should look at first. */
  async countNeedingAttention(actor: Actor): Promise<number> {
    requireAgentAdmin(actor);
    const [row] = await db()
      .select({ n: sql<number>`count(*)::int` })
      .from(complaints)
      .where(
        and(
          inArray(complaints.status, ["new", "triaged", "in_progress"]),
          sql`(${complaints.severity} IN ('high','urgent') OR (${complaints.status} = 'new' AND ${complaints.createdAt} < now() - interval '2 days'))`,
        ),
      );
    return row?.n ?? 0;
  }

  async get(actor: Actor, id: string) {
    requireAgentAdmin(actor);
    assertUuid(id, "Complaint");
    const [row] = await db()
      .select({ complaint: complaints, email: users.email })
      .from(complaints)
      .innerJoin(users, eq(users.id, complaints.userId))
      .where(eq(complaints.id, id));
    if (!row) throw notFound("Complaint not found.");
    const events = await db()
      .select()
      .from(complaintEvents)
      .where(eq(complaintEvents.complaintId, id))
      .orderBy(asc(complaintEvents.createdAt));
    return { ...row, events };
  }

  async update(actor: Actor, id: string, params: unknown): Promise<Complaint> {
    const admin = requireAgentAdmin(actor);
    assertUuid(id, "Complaint");
    const input = parseOrFail(updateSchema, params, "Invalid update.");
    return db().transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(complaints)
        .where(eq(complaints.id, id))
        .for("update");
      if (!current) throw notFound("Complaint not found.");
      if (current.status === "closed") {
        throw conflict("A closed complaint cannot be changed.");
      }
      if (
        input.status &&
        input.status !== current.status &&
        !canTransitionComplaint(current.status, input.status)
      ) {
        throw conflict(
          `A ${current.status} complaint cannot become ${input.status}.`,
        );
      }
      const next = input.status ?? current.status;
      const note = input.resolutionNote ?? current.resolutionNote;
      if (next === "resolved" && !note) {
        throw conflict(
          "Write what was done in the resolution note before resolving.",
        );
      }
      const finished = next === "resolved" || next === "closed";
      const [row] = await tx
        .update(complaints)
        .set({
          status: next,
          severity: input.severity ?? current.severity,
          category: input.category ?? current.category,
          // A person who sets the severity decides whether it is escalated:
          // high or urgent escalates it, low or medium clears a wrong flag.
          // Without a severity in the request, nothing changes.
          escalated: input.severity
            ? input.severity === "high" || input.severity === "urgent"
            : current.escalated,
          resolutionNote: note,
          draftReply: input.draftReply ?? current.draftReply,
          // The first member of staff to handle it keeps it; a later update
          // does not quietly take it over.
          assignedToUserId:
            current.assignedToUserId ??
            (input.assignToMe ? admin.userId : null),
          resolvedAt: finished ? (current.resolvedAt ?? sql`now()`) : null,
          updatedAt: sql`now()`,
        })
        .where(eq(complaints.id, id))
        .returning();

      const log = (kind: string, summary: string) =>
        tx.insert(complaintEvents).values({
          complaintId: id,
          actorUserId: admin.userId,
          kind,
          summary,
        });
      if (input.status && input.status !== current.status) {
        await log("status_changed", `${current.status} to ${next}.`);
      }
      if (input.severity && input.severity !== current.severity) {
        await log(
          "severity_changed",
          `Severity ${current.severity} to ${input.severity} by staff.`,
        );
      }
      if (
        (input.severity === "high" || input.severity === "urgent") &&
        !current.escalated
      ) {
        await log("escalated", `Escalated by staff, ${input.severity}.`);
      }
      if (input.category && input.category !== current.category) {
        await log(
          "category_changed",
          `Category ${current.category} to ${input.category} by staff.`,
        );
      }
      if (input.resolutionNote !== undefined) {
        await log("note_set", "Resolution note written.");
      }
      if (input.assignToMe && !current.assignedToUserId) {
        await log("assigned", "Assigned to staff.");
      }
      return row;
    });
  }
}
