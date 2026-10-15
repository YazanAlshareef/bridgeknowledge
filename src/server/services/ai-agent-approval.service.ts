import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import {
  requireAgentAdmin,
  requireAgentMonitoringReader,
  requireAgentRuntime,
} from "@/server/auth/ai-agent-access";
import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  aiAgentApprovals,
  aiAgentExecutions,
  aiAgents,
  users,
} from "@/server/db/schema";
import {
  agentAcceptsTasks,
  canTransitionApproval,
  type AiApprovalStatus,
} from "@/server/domain/ai-agents";
import { conflict, forbidden, notFound } from "@/server/errors";
import { redactSummary } from "@/server/security/redact";
import { settleContactsForApproval } from "@/server/services/agent-contact-sync";
import {
  LIMITS,
  assertUuid,
  parseOrFail,
  recordEvent,
  zOptionalText,
  type DbLike,
} from "@/server/services/ai-agent-shared";

/**
 * Approvals for sensitive agent actions (D-0036).
 *
 * Enforcement is HERE, on the server, in two halves that cannot be reached
 * from the same side:
 *
 *  - `decide` is the administrator's door. It needs an admin session and is the
 *    only way a pending approval becomes approved.
 *  - `consume` is the runtime's door. It needs a `system` actor, and atomically
 *    turns ONE approved, unexpired approval into `consumed` for exactly the
 *    execution and action it names. A second use finds nothing to consume.
 *
 * An agent has no way to approve its own request, and a stolen administrator
 * session has no way to fabricate an agent's report.
 */

export interface ApprovalRow {
  id: string;
  agentKey: string;
  agentNameEn: string;
  agentNameAr: string;
  executionId: string;
  taskDescription: string;
  actionKey: string;
  description: string;
  payloadSummary: string | null;
  status: AiApprovalStatus;
  /** A pending approval past its expiry can no longer be approved. */
  expired: boolean;
  requestedAt: Date;
  expiresAt: Date;
  decidedAt: Date | null;
  decidedBy: string | null;
  decisionNote: string | null;
  consumedAt: Date | null;
  outcome: "success" | "failure" | null;
}

const decisionSchema = z
  .object({
    decision: z.enum(["approve", "reject", "cancel"]),
    note: zOptionalText(LIMITS.note),
  })
  .strict();

const NEXT_STATUS = {
  approve: "approved",
  reject: "rejected",
  cancel: "cancelled",
} as const;

export class AiAgentApprovalService {
  /** The queue: pending first (oldest first), then recent decisions. Administrators only. */
  async list(
    actor: Actor,
    options: {
      status?: AiApprovalStatus;
      executionId?: string;
      id?: string;
      limit?: number;
    } = {},
  ): Promise<ApprovalRow[]> {
    requireAgentMonitoringReader(actor);
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const conditions = [];
    if (options.status)
      conditions.push(eq(aiAgentApprovals.status, options.status));
    if (options.id) {
      assertUuid(options.id, "Approval");
      conditions.push(eq(aiAgentApprovals.id, options.id));
    }
    if (options.executionId) {
      assertUuid(options.executionId, "Execution");
      conditions.push(eq(aiAgentApprovals.executionId, options.executionId));
    }

    const rows = await db()
      .select({
        approval: aiAgentApprovals,
        agentKey: aiAgents.key,
        agentNameEn: aiAgents.nameEn,
        agentNameAr: aiAgents.nameAr,
        taskDescription: aiAgentExecutions.taskDescription,
        decidedByEmail: users.email,
        expired: sql<boolean>`${aiAgentApprovals.status} = 'pending' AND ${aiAgentApprovals.expiresAt} <= now()`,
      })
      .from(aiAgentApprovals)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentApprovals.agentId))
      .innerJoin(
        aiAgentExecutions,
        eq(aiAgentExecutions.id, aiAgentApprovals.executionId),
      )
      .leftJoin(users, eq(users.id, aiAgentApprovals.decidedByUserId))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(
        // Pending (not yet expired) first, oldest request first: that is the work.
        sql`CASE WHEN ${aiAgentApprovals.status} = 'pending' THEN 0 ELSE 1 END`,
        sql`CASE WHEN ${aiAgentApprovals.status} = 'pending' THEN ${aiAgentApprovals.requestedAt} END ASC`,
        desc(aiAgentApprovals.requestedAt),
      )
      .limit(limit);

    return rows.map((row) => ({
      id: row.approval.id,
      agentKey: row.agentKey,
      agentNameEn: row.agentNameEn,
      agentNameAr: row.agentNameAr,
      executionId: row.approval.executionId,
      taskDescription: row.taskDescription,
      actionKey: row.approval.actionKey,
      description: row.approval.description,
      payloadSummary: row.approval.payloadSummary,
      status: row.approval.status,
      expired: row.expired,
      requestedAt: row.approval.requestedAt,
      expiresAt: row.approval.expiresAt,
      decidedAt: row.approval.decidedAt,
      decidedBy: row.decidedByEmail,
      decisionNote: row.approval.decisionNote,
      consumedAt: row.approval.consumedAt,
      outcome: row.approval.outcome,
    }));
  }

  /**
   * Approve, reject or cancel. Administrators only.
   *
   * One conditional UPDATE does the work: it succeeds only if the approval is
   * still in the state that allows the move, so two administrators clicking at
   * once cannot both win and an approval cannot be decided twice. The decision,
   * who made it and the event are written in the same transaction.
   */
  async decide(
    actor: Actor,
    approvalId: string,
    params: unknown,
  ): Promise<ApprovalRow> {
    const admin = requireAgentAdmin(actor);
    assertUuid(approvalId, "Approval");
    const { decision, note } = parseOrFail(
      decisionSchema,
      params,
      'Send { "decision": "approve" | "reject" | "cancel", "note"?: string }.',
    );
    const target = NEXT_STATUS[decision];

    await db().transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(aiAgentApprovals)
        .where(eq(aiAgentApprovals.id, approvalId))
        .for("update");
      if (!current) throw notFound("Approval not found.");

      if (!canTransitionApproval(current.status, target)) {
        throw conflict(`This approval is already ${current.status}.`, {
          reason: "invalid_transition",
          status: current.status,
        });
      }
      // Approving something that has gone stale would authorise an action the
      // agent asked for a day ago, in a situation that may have changed.
      if (target === "approved" && current.expiresAt.getTime() <= Date.now()) {
        throw conflict(
          "This approval request has expired. Ask the agent to request it again.",
          {
            reason: "expired",
          },
        );
      }

      const [updated] = await tx
        .update(aiAgentApprovals)
        .set({
          status: target,
          decidedByUserId: admin.userId,
          decidedAt: sql`now()`,
          decisionNote: redactSummary(note, LIMITS.note),
        })
        // The same guard the check above made, now enforced by the database.
        .where(
          and(
            eq(aiAgentApprovals.id, approvalId),
            eq(aiAgentApprovals.status, current.status),
          ),
        )
        .returning({ id: aiAgentApprovals.id });
      if (!updated)
        throw conflict("This approval changed while you were deciding.");

      // A message waiting on this approval follows the decision (D-0051).
      await settleContactsForApproval(
        tx,
        approvalId,
        decision === "approve"
          ? "approved"
          : decision === "reject"
            ? "rejected"
            : "cancelled",
      );

      await recordEvent(tx, {
        agentId: current.agentId,
        executionId: current.executionId,
        type: "approval.decided",
        actorUserId: admin.userId,
        summary: `${decision === "approve" ? "Approved" : decision === "reject" ? "Rejected" : "Cancelled"}: ${current.actionKey}`,
        data: {
          approvalId,
          actionKey: current.actionKey,
          decision: target,
          note: note ?? null,
        },
      });
    });

    const [row] = await this.list(actor, { id: approvalId, limit: 1 });
    if (!row) throw notFound("Approval not found.");
    return row;
  }

  /** The runtime reads one approval to learn what was decided. */
  async getForRuntime(
    actor: Actor,
    approvalId: string,
  ): Promise<{
    id: string;
    status: AiApprovalStatus;
    executionId: string;
    actionKey: string;
  }> {
    requireAgentRuntime(actor);
    assertUuid(approvalId, "Approval");
    const [row] = await db()
      .select({
        id: aiAgentApprovals.id,
        status: aiAgentApprovals.status,
        executionId: aiAgentApprovals.executionId,
        actionKey: aiAgentApprovals.actionKey,
      })
      .from(aiAgentApprovals)
      .where(eq(aiAgentApprovals.id, approvalId));
    if (!row) throw notFound("Approval not found.");
    return row;
  }

  /**
   * Spend an approval. THE gate for a sensitive action.
   *
   * Succeeds only when ONE approval is `approved`, unexpired, and names exactly
   * this execution and this action; it flips to `consumed` in the same statement,
   * so it can never authorise a second run. The agent must also still be allowed
   * to act: a paused or disabled agent cannot spend an approval it was given
   * before it was stopped. Otherwise it throws `forbidden`, and the caller must
   * not perform the action.
   */
  async consume(
    actor: Actor,
    input: { executionId: string; actionKey: string; approvalId: string },
    executor: DbLike = db(),
  ): Promise<{ approvalId: string }> {
    requireAgentRuntime(actor);
    assertUuid(input.approvalId, "Approval");
    assertUuid(input.executionId, "Execution");

    const [agent] = await executor
      .select({
        implementationStatus: aiAgents.implementationStatus,
        controlState: aiAgents.controlState,
      })
      .from(aiAgentExecutions)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentExecutions.agentId))
      .where(eq(aiAgentExecutions.id, input.executionId));
    if (!agent) throw notFound("Execution not found.");
    const acceptance = agentAcceptsTasks(agent);
    if (!acceptance.ok && acceptance.reason !== "not_implemented") {
      throw forbidden(
        `Approval cannot be used: the agent is ${acceptance.reason}.`,
      );
    }

    const [spent] = await executor
      .update(aiAgentApprovals)
      .set({ status: "consumed", consumedAt: sql`now()` })
      .where(
        and(
          eq(aiAgentApprovals.id, input.approvalId),
          eq(aiAgentApprovals.executionId, input.executionId),
          eq(aiAgentApprovals.actionKey, input.actionKey),
          eq(aiAgentApprovals.status, "approved"),
          sql`${aiAgentApprovals.expiresAt} > now()`,
        ),
      )
      .returning({ id: aiAgentApprovals.id });

    if (!spent) {
      // Not said which of the reasons it was beyond what the caller may know.
      throw forbidden("A valid, unused approval is required for this action.");
    }
    return { approvalId: spent.id };
  }

  /** When an execution ends, whatever it was still waiting on is withdrawn by the system. */
  async cancelOpenForExecution(
    executor: DbLike,
    executionId: string,
    why: string,
  ): Promise<number> {
    const open = await executor
      .update(aiAgentApprovals)
      .set({ status: "cancelled", decisionNote: why.slice(0, LIMITS.note) })
      .where(
        and(
          eq(aiAgentApprovals.executionId, executionId),
          inArray(aiAgentApprovals.status, ["pending", "approved"]),
        ),
      )
      .returning({ id: aiAgentApprovals.id });
    for (const approval of open) {
      await settleContactsForApproval(executor, approval.id, "cancelled");
    }
    return open.length;
  }
}
