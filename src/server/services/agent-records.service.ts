import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import {
  requireAgentAdmin,
  requireAgentMonitoringReader,
  requireAgentRuntime,
} from "@/server/auth/ai-agent-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  aiAgentCodeChanges,
  aiAgentContacts,
  aiAgentDecisions,
  aiAgentExecutions,
  aiAgentTasks,
  aiAgents,
  aiIntegrationChecks,
} from "@/server/db/schema";
import {
  CI_STATUSES,
  CODE_CHANGE_KINDS,
  CONTACT_CHANNELS,
  CONTACT_INTEGRATION,
  CONTACT_RECIPIENT_KINDS,
  CONTACT_STATUSES,
  DECISION_KINDS,
  ORG_LIMITS,
  ORG_TOOLS,
  canTransitionContact,
  isTerminalTask,
  contactDisplay,
  isCommitSha,
  isProtectedBranch,
  isRecipientRef,
  toolAllowed,
  type ContactStatus,
} from "@/server/domain/agent-org";
import {
  conflict,
  forbidden,
  notFound,
  validationFailed,
} from "@/server/errors";
import { redactSummary } from "@/server/security/redact";
import {
  cancelContactApproval,
  withdrawContact,
} from "@/server/services/agent-contact-sync";
import { AiAgentApprovalService } from "@/server/services/ai-agent-approval.service";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";
import {
  LIMITS,
  assertUuid,
  findAgentByKey,
  findAgentByKeyShared,
  parseOrFail,
  recordEvent,
  requireNotStopped,
  zOptionalText,
  zText,
  type AgentRow,
  type DbLike,
} from "@/server/services/ai-agent-shared";

/**
 * What an agent decided, whom it contacted and what it committed (D-0051).
 *
 * Everything here is written by the runtime on an agent's behalf and read by
 * an administrator. The runtime names the agent; the service checks that the
 * agent is the one the task belongs to, so one agent cannot write another's
 * record. Nothing stores raw reasoning: text is bounded and redacted first.
 */

const agentKey = zText(LIMITS.key);

const decisionSchema = z
  .object({
    agentKey,
    taskId: z.uuid(),
    executionId: z.uuid().optional(),
    kind: z.enum(DECISION_KINDS),
    summary: zText(ORG_LIMITS.decisionSummary),
    options: z
      .array(
        z
          .object({
            label: zText(ORG_LIMITS.decisionOption),
            whyNot: zOptionalText(ORG_LIMITS.decisionOption),
          })
          .strict(),
      )
      .max(ORG_LIMITS.decisionOptions)
      .default([]),
    chosen: zOptionalText(ORG_LIMITS.decisionChosen),
    rationale: zOptionalText(ORG_LIMITS.decisionRationale),
  })
  .strict()
  .refine((d) => d.kind !== "decision" || Boolean(d.chosen), {
    message: "A decision names what was chosen.",
    path: ["chosen"],
  });

const draftSchema = z
  .object({
    agentKey,
    taskId: z.uuid(),
    executionId: z.uuid().optional(),
    channel: z.enum(CONTACT_CHANNELS),
    recipientKind: z.enum(CONTACT_RECIPIENT_KINDS),
    recipientRef: zText(100),
    subject: zOptionalText(ORG_LIMITS.contactSubject),
    bodySummary: zText(ORG_LIMITS.contactBody),
  })
  .strict();

const askApprovalSchema = z
  .object({
    agentKey,
    executionId: z.uuid(),
    ttlMinutes: z.number().int().min(1).max(10_080).optional(),
  })
  .strict();

const sendSchema = z
  .object({
    agentKey,
    provider: zText(60),
    providerMessageId: zText(200),
  })
  .strict();

const failSchema = z.object({ agentKey, reason: zText(300) }).strict();

const cancelSchema = z.object({ agentKey: agentKey.optional() }).strict();

const codeSchema = z
  .object({
    agentKey,
    taskId: z.uuid().optional(),
    kind: z.enum(CODE_CHANGE_KINDS),
    repo: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
    branch: zText(200),
    sha: z.string().trim().toLowerCase().optional(),
    prNumber: z.number().int().positive().optional(),
    title: zText(ORG_LIMITS.codeTitle),
    url: z
      .string()
      .trim()
      .max(500)
      .refine((u) => u.startsWith("https://"), "Use an https address.")
      .optional(),
    ciStatus: z.enum(CI_STATUSES).default("unknown"),
  })
  .strict();

const limitParam = z.coerce.number().int().min(1).max(300).optional();
const decisionQuery = z
  .object({
    task: z.uuid().optional(),
    agent: agentKey.optional(),
    limit: limitParam,
  })
  .strict();
const codeQuery = decisionQuery;
const contactQuery = z
  .object({
    task: z.uuid().optional(),
    agent: agentKey.optional(),
    status: z.enum(CONTACT_STATUSES).optional(),
    limit: limitParam,
  })
  .strict();

export interface DecisionRow {
  id: string;
  taskId: string;
  taskReference: string;
  agentKey: string;
  agentNameEn: string;
  agentNameAr: string;
  kind: (typeof DECISION_KINDS)[number];
  summary: string;
  options: { label: string; whyNot?: string | null }[];
  chosen: string | null;
  rationale: string | null;
  createdAt: Date;
}

export interface ContactRow {
  id: string;
  taskId: string;
  taskReference: string;
  agentKey: string;
  agentNameEn: string;
  agentNameAr: string;
  channel: (typeof CONTACT_CHANNELS)[number];
  recipientKind: (typeof CONTACT_RECIPIENT_KINDS)[number];
  recipientRef: string;
  subject: string | null;
  bodySummary: string;
  status: ContactStatus;
  /** What the screen says: only `sent` is a send. */
  display: "sent" | "not_sent" | "failed";
  approvalId: string | null;
  provider: string | null;
  providerMessageId: string | null;
  sentAt: Date | null;
  failureReason: string | null;
  createdAt: Date;
}

export interface CodeChangeRow {
  id: string;
  agentKey: string;
  agentNameEn: string;
  agentNameAr: string;
  taskId: string | null;
  kind: (typeof CODE_CHANGE_KINDS)[number];
  repo: string;
  branch: string;
  sha: string | null;
  prNumber: number | null;
  title: string;
  url: string | null;
  ciStatus: (typeof CI_STATUSES)[number];
  /** `reported` is the agent's word; `github` was read from GitHub. */
  source: "reported" | "github";
  verifiedAt: Date | null;
  recordedAt: Date;
}

/** The agent must be the one the task is assigned to, or the one that made it. */
async function taskOfAgent(
  executor: DbLike,
  agent: AgentRow,
  taskId: string,
): Promise<{ id: string; reference: string }> {
  const [task] = await executor
    .select({
      id: aiAgentTasks.id,
      reference: aiAgentTasks.reference,
      assignee: aiAgentTasks.assigneeAgentId,
      creator: aiAgentTasks.createdByAgentId,
    })
    .from(aiAgentTasks)
    .where(eq(aiAgentTasks.id, taskId));
  if (!task) throw notFound("Task not found.");
  if (task.assignee !== agent.id && task.creator !== agent.id) {
    throw forbidden("That task does not belong to this agent.");
  }
  return task;
}

async function executionOfAgent(
  executor: DbLike,
  agent: AgentRow,
  executionId: string,
): Promise<void> {
  const [execution] = await executor
    .select({ agentId: aiAgentExecutions.agentId })
    .from(aiAgentExecutions)
    .where(eq(aiAgentExecutions.id, executionId));
  if (!execution || execution.agentId !== agent.id) {
    throw notFound("Execution not found.");
  }
}

function requireTool(agent: AgentRow, tool: string): void {
  if (!toolAllowed(agent, tool)) {
    throw forbidden("This agent is not permitted to do that.");
  }
}

function clampLimit(limit: number | undefined): number {
  return Math.min(Math.max(limit ?? 100, 1), 300);
}

export class AgentRecordsService {
  // --- decisions -----------------------------------------------------------

  async recordDecision(actor: Actor, params: unknown): Promise<DecisionRow> {
    requireAgentRuntime(actor);
    const input = parseOrFail(
      decisionSchema,
      params,
      "Send { agentKey, taskId, kind, summary, options?, chosen?, rationale? }.",
    );
    const id = await db().transaction(async (tx) => {
      const agent = await findAgentByKey(tx, input.agentKey);
      requireNotStopped(agent);
      const task = await taskOfAgent(tx, agent, input.taskId);
      if (input.executionId) {
        await executionOfAgent(tx, agent, input.executionId);
      }
      const [created] = await tx
        .insert(aiAgentDecisions)
        .values({
          taskId: task.id,
          agentId: agent.id,
          executionId: input.executionId ?? null,
          kind: input.kind,
          summary:
            redactSummary(input.summary, ORG_LIMITS.decisionSummary) ??
            "(redacted)",
          options: input.options.map((o) => ({
            label:
              redactSummary(o.label, ORG_LIMITS.decisionOption) ?? "(redacted)",
            whyNot: redactSummary(o.whyNot, ORG_LIMITS.decisionOption),
          })),
          chosen: redactSummary(input.chosen, ORG_LIMITS.decisionChosen),
          rationale: redactSummary(
            input.rationale,
            ORG_LIMITS.decisionRationale,
          ),
        })
        .returning({ id: aiAgentDecisions.id });
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: input.executionId ?? null,
        orgTaskId: task.id,
        type: "org.decision_recorded",
        summary: `${task.reference} ${input.kind}: ${input.summary}`,
        data: { decisionId: created.id, kind: input.kind },
      });
      return created.id;
    });
    const [row] = await this.listDecisions(actor, { id, limit: 1 });
    return row;
  }

  async listDecisions(
    actor: Actor,
    options: {
      id?: string;
      taskId?: string;
      agentKey?: string;
      limit?: number;
    } = {},
  ): Promise<DecisionRow[]> {
    requireAgentMonitoringReader(actor);
    const conditions = [];
    if (options.id) {
      assertUuid(options.id, "Decision");
      conditions.push(eq(aiAgentDecisions.id, options.id));
    }
    if (options.taskId) {
      assertUuid(options.taskId, "Task");
      conditions.push(eq(aiAgentDecisions.taskId, options.taskId));
    }
    if (options.agentKey) conditions.push(eq(aiAgents.key, options.agentKey));
    const rows = await db()
      .select({
        d: aiAgentDecisions,
        taskReference: aiAgentTasks.reference,
        agentKey: aiAgents.key,
        agentNameEn: aiAgents.nameEn,
        agentNameAr: aiAgents.nameAr,
      })
      .from(aiAgentDecisions)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentDecisions.agentId))
      .innerJoin(aiAgentTasks, eq(aiAgentTasks.id, aiAgentDecisions.taskId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(aiAgentDecisions.createdAt))
      .limit(clampLimit(options.limit));
    return rows.map((r) => ({
      id: r.d.id,
      taskId: r.d.taskId,
      taskReference: r.taskReference,
      agentKey: r.agentKey,
      agentNameEn: r.agentNameEn,
      agentNameAr: r.agentNameAr,
      kind: r.d.kind,
      summary: r.d.summary,
      options: r.d.options as DecisionRow["options"],
      chosen: r.d.chosen,
      rationale: r.d.rationale,
      createdAt: r.d.createdAt,
    }));
  }

  // --- contacts ------------------------------------------------------------

  /** A draft. Nothing is sent, and the record says so. */
  async draftContact(actor: Actor, params: unknown): Promise<ContactRow> {
    requireAgentRuntime(actor);
    const input = parseOrFail(
      draftSchema,
      params,
      "Send { agentKey, taskId, channel, recipientKind, recipientRef, subject?, bodySummary }.",
    );
    if (!isRecipientRef(input.recipientRef)) {
      throw validationFailed(
        "Name the recipient by reference (for example user:<uuid>), never by address or number.",
      );
    }
    const id = await db().transaction(async (tx) => {
      const agent = await findAgentByKey(tx, input.agentKey);
      requireNotStopped(agent);
      requireTool(agent, ORG_TOOLS.draftContact);
      const task = await taskOfAgent(tx, agent, input.taskId);
      if (input.executionId) {
        await executionOfAgent(tx, agent, input.executionId);
      }
      const [created] = await tx
        .insert(aiAgentContacts)
        .values({
          taskId: task.id,
          agentId: agent.id,
          executionId: input.executionId ?? null,
          channel: input.channel,
          recipientKind: input.recipientKind,
          recipientRef: input.recipientRef.toLowerCase(),
          subject: redactSummary(input.subject, ORG_LIMITS.contactSubject),
          bodySummary:
            redactSummary(input.bodySummary, ORG_LIMITS.contactBody) ??
            "(redacted)",
        })
        .returning({ id: aiAgentContacts.id });
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: input.executionId ?? null,
        orgTaskId: task.id,
        type: "org.contact_drafted",
        summary: `Drafted ${input.channel} to ${input.recipientKind}. Not sent.`,
        data: { contactId: created.id, channel: input.channel },
      });
      return created.id;
    });
    return this.contact(actor, id);
  }

  /**
   * Ask a person to approve sending a draft. Opens the approval on the agent's
   * execution (which then waits) and ties the contact to it.
   */
  async requestContactApproval(
    actor: Actor,
    contactId: string,
    params: unknown,
  ): Promise<ContactRow> {
    requireAgentRuntime(actor);
    assertUuid(contactId, "Contact");
    const input = parseOrFail(
      askApprovalSchema,
      params,
      "Send { agentKey, executionId, ttlMinutes? }.",
    );
    const agent = await findAgentByKey(db(), input.agentKey);
    requireNotStopped(agent);
    requireTool(agent, ORG_TOOLS.sendContact);
    await executionOfAgent(db(), agent, input.executionId);
    const current = await this.ownContact(agent, contactId);
    if (current.status !== "drafted") {
      throw conflict(`A ${current.status} contact cannot be put up again.`);
    }
    const { approvalId } = await new AiAgentExecutionService().requestApproval(
      actor,
      input.executionId,
      {
        actionKey: ORG_TOOLS.sendContact,
        description: `Send a ${current.channel} message to a ${current.recipientKind}.`,
        payloadSummary: current.subject ?? current.bodySummary,
        ...(input.ttlMinutes ? { ttlMinutes: input.ttlMinutes } : {}),
      },
    );
    await db().transaction(async (tx) => {
      const [moved] = await tx
        .update(aiAgentContacts)
        .set({
          status: "awaiting_approval",
          approvalId,
          executionId: input.executionId,
        })
        .where(
          and(
            eq(aiAgentContacts.id, contactId),
            eq(aiAgentContacts.status, "drafted"),
          ),
        )
        .returning({ id: aiAgentContacts.id });
      if (!moved) throw conflict("This contact changed while you asked.");
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: input.executionId,
        orgTaskId: current.taskId,
        type: "org.contact_status",
        summary: "Waiting for a person to approve sending. Not sent.",
        data: { contactId, status: "awaiting_approval", approvalId },
      });
    });
    return this.contact(actor, contactId);
  }

  /**
   * The runtime reports that the provider took the message. THE only way a
   * contact becomes `sent`, and it needs all of: the contact approved, the
   * channel's integration last checked ok, an approval that can still be spent
   * (it is spent here) and the provider's own message id.
   */
  async recordSend(
    actor: Actor,
    contactId: string,
    params: unknown,
  ): Promise<ContactRow> {
    requireAgentRuntime(actor);
    assertUuid(contactId, "Contact");
    const input = parseOrFail(
      sendSchema,
      params,
      "Send { agentKey, provider, providerMessageId }.",
    );
    const agent = await findAgentByKey(db(), input.agentKey);
    const preview = await this.ownContact(agent, contactId);

    const integration = CONTACT_INTEGRATION[preview.channel];
    if (!integration) {
      throw conflict(
        `No integration for ${preview.channel} is built, so a send cannot be recorded.`,
      );
    }
    const [check] = await db()
      .select({ outcome: aiIntegrationChecks.outcome })
      .from(aiIntegrationChecks)
      .where(eq(aiIntegrationChecks.integrationKey, integration))
      .orderBy(desc(aiIntegrationChecks.checkedAt))
      .limit(1);
    if (check?.outcome !== "ok") {
      throw conflict(
        `The ${integration} integration has not been checked as working, so a send cannot be recorded.`,
      );
    }

    try {
      await db().transaction(async (tx) => {
        // The permission and the kill switch are asked again NOW, not at the
        // time of the approval: removing contact.send, prohibiting it or
        // pausing the agent stops a send that was already approved.
        // Share-locked: a pause that is still committing is waited for.
        const now = await findAgentByKeyShared(tx, input.agentKey);
        requireNotStopped(now);
        requireTool(now, ORG_TOOLS.sendContact);
        // The task and every task above it must still be open. Locked root
        // first, the order a cancel takes them (a parent, then its subtasks),
        // so the two cannot deadlock; the contact comes last.
        const chain = await ancestorTaskIds(tx, preview.taskId);
        const tree = await tx
          .select({ status: aiAgentTasks.status })
          .from(aiAgentTasks)
          .where(inArray(aiAgentTasks.id, chain))
          .orderBy(asc(aiAgentTasks.depth))
          .for("share");
        if (
          tree.length !== chain.length ||
          tree.some((t) => isTerminalTask(t.status))
        ) {
          throw conflict(
            "Its task has ended, so this message cannot be recorded as sent.",
          );
        }
        const [contact] = await tx
          .select()
          .from(aiAgentContacts)
          .where(eq(aiAgentContacts.id, contactId))
          .for("update");
        if (!contact) throw notFound("Contact not found.");
        if (
          contact.status !== "approved" ||
          !contact.approvalId ||
          !contact.executionId
        ) {
          throw conflict(
            `A ${contact.status} contact cannot be recorded as sent.`,
          );
        }
        await new AiAgentApprovalService().consume(
          actor,
          {
            executionId: contact.executionId,
            actionKey: ORG_TOOLS.sendContact,
            approvalId: contact.approvalId,
          },
          tx,
        );
        await tx
          .update(aiAgentContacts)
          .set({
            status: "sent",
            provider: input.provider,
            providerMessageId: input.providerMessageId,
            sentAt: sql`now()`,
          })
          .where(eq(aiAgentContacts.id, contactId));
        await recordEvent(tx, {
          agentId: agent.id,
          executionId: contact.executionId,
          orgTaskId: contact.taskId,
          type: "org.contact_status",
          outcome: "success",
          summary: `Sent by ${input.provider}.`,
          data: { contactId, status: "sent", provider: input.provider },
        });
      });
    } catch (error) {
      if (
        causeChain(error).includes("ai_agent_contacts_provider_message_uidx")
      ) {
        throw conflict("That provider message is already recorded.");
      }
      throw error;
    }
    return this.contact(actor, contactId);
  }

  /** The send was tried and failed. The contact is final and says why. */
  async recordSendFailure(
    actor: Actor,
    contactId: string,
    params: unknown,
  ): Promise<ContactRow> {
    requireAgentRuntime(actor);
    assertUuid(contactId, "Contact");
    const input = parseOrFail(failSchema, params, "Send { agentKey, reason }.");
    const agent = await findAgentByKey(db(), input.agentKey);
    const current = await this.ownContact(agent, contactId);
    if (!canTransitionContact(current.status, "failed")) {
      throw conflict(`A ${current.status} contact cannot be marked failed.`);
    }
    await db().transaction(async (tx) => {
      const [moved] = await tx
        .update(aiAgentContacts)
        .set({
          status: "failed",
          failureReason: redactSummary(input.reason, 300) ?? "The send failed.",
        })
        .where(
          and(
            eq(aiAgentContacts.id, contactId),
            eq(aiAgentContacts.status, current.status),
          ),
        )
        .returning({ id: aiAgentContacts.id });
      if (!moved) throw conflict("This contact changed while you updated it.");
      await cancelContactApproval(tx, current.approvalId, "The send failed.");
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: current.executionId,
        orgTaskId: current.taskId,
        type: "org.contact_status",
        outcome: "failure",
        summary: "The send failed. Nothing was delivered.",
        data: { contactId, status: "failed" },
      });
    });
    return this.contact(actor, contactId);
  }

  /** An administrator, or the agent that owns the draft, withdraws it. */
  async cancelContact(
    actor: Actor,
    contactId: string,
    params: unknown = {},
  ): Promise<ContactRow> {
    assertUuid(contactId, "Contact");
    const input = parseOrFail(cancelSchema, params, "Send { agentKey? }.");
    const admin = actor.kind === "system" ? null : requireAgentAdmin(actor);
    if (!admin) {
      if (!input.agentKey) throw validationFailed("Say which agent is asking.");
    } else if (input.agentKey) {
      throw validationFailed("An administrator cancels as themselves.");
    }

    await db().transaction(async (tx) => {
      const [contact] = await tx
        .select()
        .from(aiAgentContacts)
        .where(eq(aiAgentContacts.id, contactId))
        .for("update");
      if (!contact) throw notFound("Contact not found.");
      if (input.agentKey) {
        const agent = await findAgentByKey(tx, input.agentKey);
        if (contact.agentId !== agent.id) {
          throw forbidden("That contact does not belong to this agent.");
        }
      }
      if (!canTransitionContact(contact.status, "cancelled")) {
        throw conflict(`A ${contact.status} contact cannot be cancelled.`);
      }
      await withdrawContact(tx, contact, admin?.userId ?? null);
    });
    return this.contact(actor, contactId);
  }

  async listContacts(
    actor: Actor,
    options: {
      id?: string;
      taskId?: string;
      agentKey?: string;
      status?: ContactStatus;
      limit?: number;
    } = {},
  ): Promise<ContactRow[]> {
    requireAgentMonitoringReader(actor);
    const conditions = [];
    if (options.id) {
      assertUuid(options.id, "Contact");
      conditions.push(eq(aiAgentContacts.id, options.id));
    }
    if (options.taskId) {
      assertUuid(options.taskId, "Task");
      conditions.push(eq(aiAgentContacts.taskId, options.taskId));
    }
    if (options.agentKey) conditions.push(eq(aiAgents.key, options.agentKey));
    if (options.status) {
      if (!(CONTACT_STATUSES as readonly string[]).includes(options.status)) {
        throw validationFailed("Unknown contact status.");
      }
      conditions.push(eq(aiAgentContacts.status, options.status));
    }
    const rows = await db()
      .select({
        c: aiAgentContacts,
        taskReference: aiAgentTasks.reference,
        agentKey: aiAgents.key,
        agentNameEn: aiAgents.nameEn,
        agentNameAr: aiAgents.nameAr,
      })
      .from(aiAgentContacts)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentContacts.agentId))
      .innerJoin(aiAgentTasks, eq(aiAgentTasks.id, aiAgentContacts.taskId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(aiAgentContacts.createdAt))
      .limit(clampLimit(options.limit));
    return rows.map((r) => ({
      id: r.c.id,
      taskId: r.c.taskId,
      taskReference: r.taskReference,
      agentKey: r.agentKey,
      agentNameEn: r.agentNameEn,
      agentNameAr: r.agentNameAr,
      channel: r.c.channel,
      recipientKind: r.c.recipientKind,
      recipientRef: r.c.recipientRef,
      subject: r.c.subject,
      bodySummary: r.c.bodySummary,
      status: r.c.status,
      display: contactDisplay(r.c.status),
      approvalId: r.c.approvalId,
      provider: r.c.provider,
      providerMessageId: r.c.providerMessageId,
      sentAt: r.c.sentAt,
      failureReason: r.c.failureReason,
      createdAt: r.c.createdAt,
    }));
  }

  /** The three lists for an HTTP query string: strict, an unknown parameter is refused. */
  async listDecisionsFromQuery(actor: Actor, query: Record<string, string>) {
    requireAgentMonitoringReader(actor);
    const q = parseOrFail(decisionQuery, query, "Invalid filter.");
    return this.listDecisions(actor, {
      taskId: q.task,
      agentKey: q.agent,
      limit: q.limit,
    });
  }

  async listContactsFromQuery(actor: Actor, query: Record<string, string>) {
    requireAgentMonitoringReader(actor);
    const q = parseOrFail(contactQuery, query, "Invalid filter.");
    return this.listContacts(actor, {
      taskId: q.task,
      agentKey: q.agent,
      status: q.status,
      limit: q.limit,
    });
  }

  async listCodeChangesFromQuery(actor: Actor, query: Record<string, string>) {
    requireAgentMonitoringReader(actor);
    const q = parseOrFail(codeQuery, query, "Invalid filter.");
    return this.listCodeChanges(actor, {
      taskId: q.task,
      agentKey: q.agent,
      limit: q.limit,
    });
  }

  private async contact(actor: Actor, id: string): Promise<ContactRow> {
    const [row] = await this.listContacts(actor, { id, limit: 1 });
    if (!row) throw notFound("Contact not found.");
    return row;
  }

  private async ownContact(agent: AgentRow, contactId: string) {
    const [contact] = await db()
      .select()
      .from(aiAgentContacts)
      .where(eq(aiAgentContacts.id, contactId));
    if (!contact) throw notFound("Contact not found.");
    if (contact.agentId !== agent.id) {
      throw forbidden("That contact does not belong to this agent.");
    }
    return contact;
  }

  // --- code changes --------------------------------------------------------

  /**
   * An Engineering agent reports a commit or pull request. It is recorded as
   * REPORTED: nothing here reads GitHub, so nothing here can mark it verified.
   * A change on a protected branch is refused.
   */
  async reportCodeChange(
    actor: Actor,
    params: unknown,
  ): Promise<CodeChangeRow> {
    requireAgentRuntime(actor);
    const input = parseOrFail(
      codeSchema,
      params,
      "Send { agentKey, kind, repo, branch, sha | prNumber, title, url?, ciStatus?, taskId? }.",
    );
    if (isProtectedBranch(input.branch)) {
      throw validationFailed(
        "An agent works on its own branch and never records work on main.",
      );
    }
    if (input.kind === "commit") {
      if (!input.sha || !isCommitSha(input.sha) || input.prNumber) {
        throw validationFailed(
          "A commit has a 40-character sha and no pull request number.",
        );
      }
    } else if (!input.prNumber || input.sha) {
      throw validationFailed("A pull request has a number and no sha.");
    }

    const id = await db().transaction(async (tx) => {
      const agent = await findAgentByKey(tx, input.agentKey);
      requireNotStopped(agent);
      requireTool(agent, ORG_TOOLS.reportCode);
      const task = input.taskId
        ? await taskOfAgent(tx, agent, input.taskId)
        : null;
      const [created] = await tx
        .insert(aiAgentCodeChanges)
        .values({
          agentId: agent.id,
          taskId: task?.id ?? null,
          kind: input.kind,
          repo: input.repo,
          branch: input.branch,
          sha: input.sha ?? null,
          prNumber: input.prNumber ?? null,
          title:
            redactSummary(input.title, ORG_LIMITS.codeTitle) ?? "(redacted)",
          url: input.url ?? null,
          ciStatus: input.ciStatus,
        })
        .onConflictDoNothing()
        .returning({ id: aiAgentCodeChanges.id });
      if (!created) throw conflict("That change is already recorded.");
      if (task) {
        await recordEvent(tx, {
          agentId: agent.id,
          orgTaskId: task.id,
          type: "org.code_change_recorded",
          summary: `${input.kind === "commit" ? "Commit" : "Pull request"} on ${input.branch}: ${input.title}`,
          data: { codeChangeId: created.id, kind: input.kind },
        });
      }
      return created.id;
    });
    const [row] = await this.listCodeChanges(actor, { id, limit: 1 });
    return row;
  }

  async listCodeChanges(
    actor: Actor,
    options: {
      id?: string;
      agentKey?: string;
      taskId?: string;
      limit?: number;
    } = {},
  ): Promise<CodeChangeRow[]> {
    requireAgentMonitoringReader(actor);
    const conditions = [];
    if (options.id) {
      assertUuid(options.id, "Code change");
      conditions.push(eq(aiAgentCodeChanges.id, options.id));
    }
    if (options.taskId) {
      assertUuid(options.taskId, "Task");
      conditions.push(eq(aiAgentCodeChanges.taskId, options.taskId));
    }
    if (options.agentKey) conditions.push(eq(aiAgents.key, options.agentKey));
    const rows = await db()
      .select({
        c: aiAgentCodeChanges,
        agentKey: aiAgents.key,
        agentNameEn: aiAgents.nameEn,
        agentNameAr: aiAgents.nameAr,
      })
      .from(aiAgentCodeChanges)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentCodeChanges.agentId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(aiAgentCodeChanges.recordedAt))
      .limit(clampLimit(options.limit));
    return rows.map((r) => ({
      id: r.c.id,
      agentKey: r.agentKey,
      agentNameEn: r.agentNameEn,
      agentNameAr: r.agentNameAr,
      taskId: r.c.taskId,
      kind: r.c.kind,
      repo: r.c.repo,
      branch: r.c.branch,
      sha: r.c.sha,
      prNumber: r.c.prNumber,
      title: r.c.title,
      url: r.c.url,
      ciStatus: r.c.ciStatus,
      source: r.c.source,
      verifiedAt: r.c.verifiedAt,
      recordedAt: r.c.recordedAt,
    }));
  }
}

/**
 * A task and its ancestors, as ids. Task depth is at most 3, so the walk is
 * bounded; `parent_task_id` never changes, so reading it unlocked is safe.
 */
async function ancestorTaskIds(
  executor: DbLike,
  taskId: string,
): Promise<string[]> {
  const chain = [taskId];
  let current: string | null = taskId;
  for (let hops = 0; current && hops < 5; hops += 1) {
    const [row]: { parent: string | null }[] = await executor
      .select({ parent: aiAgentTasks.parentTaskId })
      .from(aiAgentTasks)
      .where(eq(aiAgentTasks.id, current));
    current = row?.parent ?? null;
    if (current) chain.push(current);
  }
  return chain;
}

/** Drizzle wraps the driver error; the constraint name is on the cause chain. */
function causeChain(error: unknown): string {
  const parts: string[] = [];
  for (let current: unknown = error, depth = 0; current && depth < 6; depth++) {
    if (!(current instanceof Error)) break;
    parts.push(current.message);
    const pg = current as Error & { constraint_name?: string };
    if (pg.constraint_name) parts.push(pg.constraint_name);
    current = current.cause;
  }
  return parts.join(" | ");
}
