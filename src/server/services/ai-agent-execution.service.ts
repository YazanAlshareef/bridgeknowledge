import {
  and,
  count,
  desc,
  eq,
  exists,
  gte,
  ilike,
  lt,
  or,
  sql,
} from "drizzle-orm";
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
  aiAgentEvents,
  aiAgentExecutions,
  aiAgents,
  users,
} from "@/server/db/schema";
import {
  AI_AGENT_EVENT_TYPES,
  AI_EXECUTION_STATUSES,
  AI_TRIGGER_KINDS,
  agentAcceptsTasks,
  canTransitionExecution,
  isTerminalExecution,
  requiresApproval,
  type AiAgentControlState,
  type AiAgentEventType,
  type AiApprovalStatus,
  type AiExecutionStatus,
  type AiTriggerKind,
  type AiWaitingOn,
} from "@/server/domain/ai-agents";
import { conflict, forbidden, notFound } from "@/server/errors";
import { redactSummary } from "@/server/security/redact";
import { AiAgentApprovalService } from "@/server/services/ai-agent-approval.service";
import {
  STALL_AFTER_MINUTES,
  settlePauseIfIdle,
} from "@/server/services/ai-agent-registry.service";
import {
  LIMITS,
  assertUuid,
  escapeLike,
  findAgentById,
  findAgentByKey,
  parseOrFail,
  recordEvent,
  zOptionalText,
  zText,
  zToolKey,
  type AgentRow,
  type ExecutionRow,
  type Tx,
} from "@/server/services/ai-agent-shared";

/** How many attempts one task may have. A runaway retry loop stops here. */
export const MAX_ATTEMPTS = 5;

const approvals = new AiAgentApprovalService();

/** What the runtime is told after every report, so it can notice a stop request. */
export interface ExecutionSignal {
  cancelRequested: boolean;
  agentControl: AiAgentControlState;
  agentDisabled: boolean;
}

export interface ExecutionSummary {
  id: string;
  agentKey: string;
  agentNameEn: string;
  agentNameAr: string;
  taskId: string | null;
  taskDescription: string;
  status: AiExecutionStatus;
  attempt: number;
  retryOfExecutionId: string | null;
  triggerKind: AiTriggerKind;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
  lastEventAt: Date;
  currentStep: string | null;
  nextStep: string | null;
  waitingOn: AiWaitingOn | null;
  errorSummary: string | null;
  cancelRequestedAt: Date | null;
  /** Marked running, but nothing has been reported for a while. */
  stalled: boolean;
}

export interface TimelineEvent {
  seq: number;
  type: AiAgentEventType;
  occurredAt: Date;
  summary: string | null;
  toolKey: string | null;
  integration: string | null;
  outcome: "success" | "failure" | null;
  /** The administrator behind it, when a person did it. */
  actor: string | null;
  data: unknown;
}

export interface ExecutionDetail extends ExecutionSummary {
  intendedOutcome: string | null;
  lastAction: string | null;
  /** Only what the agent reported. `null` means "not reported", never a guess. */
  progress: { current: number; total: number } | null;
  waitingDetail: string | null;
  inputSummary: string | null;
  outputSummary: string | null;
  triggerRef: string | null;
  usage: {
    inputTokens: number;
    outputTokens: number;
    estimatedCostMicroUsd: number | null;
    source: string | null;
  } | null;
  timeline: TimelineEvent[];
  approvals: {
    id: string;
    actionKey: string;
    status: AiApprovalStatus;
    description: string;
  }[];
  /** Tools the agent asked for and tools that actually ran, from the timeline. */
  toolsRequested: string[];
  toolsExecuted: { toolKey: string; outcome: "success" | "failure" }[];
  retries: { id: string; attempt: number; status: AiExecutionStatus }[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

const usageSchema = z
  .object({
    inputTokens: z.number().int().min(0).max(1_000_000_000),
    outputTokens: z.number().int().min(0).max(1_000_000_000),
    /** Only when the provider reports a reliable figure. */
    estimatedCostMicroUsd: z
      .number()
      .int()
      .min(0)
      .max(1_000_000_000_000)
      .optional(),
    source: zText(60),
  })
  .strict();

const createSchema = z
  .object({
    agentKey: zText(LIMITS.key),
    taskId: zText(LIMITS.taskId).optional(),
    description: zText(LIMITS.description),
    intendedOutcome: zOptionalText(LIMITS.description),
    trigger: z
      .object({
        kind: z.enum(AI_TRIGGER_KINDS),
        ref: zOptionalText(LIMITS.taskId),
      })
      .strict()
      .optional(),
    inputSummary: zOptionalText(LIMITS.summary),
  })
  .strict();

const startSchema = z
  .object({
    currentStep: zOptionalText(LIMITS.step),
    nextStep: zOptionalText(LIMITS.step),
  })
  .strict();

const progressSchema = z
  .object({
    message: zText(LIMITS.summary),
    currentStep: zText(LIMITS.step).nullish(),
    /** Only when the agent has actually declared it. Never inferred. */
    nextStep: zText(LIMITS.step).nullish(),
    lastAction: zText(LIMITS.step).nullish(),
    progress: z
      .object({
        current: z.number().int().min(0).max(1_000_000),
        total: z.number().int().min(1).max(1_000_000),
      })
      .strict()
      .refine((p) => p.current <= p.total, "current cannot exceed total")
      .nullish(),
    waitingOn: z.enum(["tool", "service"]).nullish(),
    waitingDetail: zText(LIMITS.step).nullish(),
  })
  .strict();

const toolRequestSchema = z
  .object({
    toolKey: zToolKey,
    integration: zOptionalText(LIMITS.key),
    summary: zOptionalText(LIMITS.summary),
    input: z.unknown().optional(),
  })
  .strict();

const toolResultSchema = z
  .object({
    toolKey: zToolKey,
    outcome: z.enum(["success", "failure"]),
    integration: zOptionalText(LIMITS.key),
    summary: zOptionalText(LIMITS.summary),
    output: z.unknown().optional(),
    /** Required for a sensitive tool: the approval that was spent for it. */
    approvalId: z.uuid().optional(),
  })
  .strict();

const approvalRequestSchema = z
  .object({
    actionKey: zToolKey,
    description: zText(LIMITS.description),
    payloadSummary: zOptionalText(LIMITS.summary),
    ttlMinutes: z.number().int().min(1).max(10_080).default(1_440),
  })
  .strict();

const succeedSchema = z
  .object({
    outputSummary: zOptionalText(LIMITS.summary),
    usage: usageSchema.optional(),
  })
  .strict();

const failSchema = z
  .object({
    error: zText(LIMITS.error),
    usage: usageSchema.optional(),
  })
  .strict();

const cancelAckSchema = z
  .object({ summary: zOptionalText(LIMITS.summary) })
  .strict();

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
  .refine(
    (v) => !Number.isNaN(Date.parse(`${v}T00:00:00.000Z`)),
    "Use a real date, YYYY-MM-DD.",
  );

const listSchema = z
  .object({
    agent: zText(LIMITS.key).optional(),
    status: z.enum(AI_EXECUTION_STATUSES).optional(),
    eventType: z.enum(AI_AGENT_EVENT_TYPES).optional(),
    from: day.optional(),
    to: day.optional(),
    q: zText(100).optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

const eventsSchema = z
  .object({
    agent: zText(LIMITS.key).optional(),
    eventType: z.enum(AI_AGENT_EVENT_TYPES).optional(),
    from: day.optional(),
    to: day.optional(),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(30),
  })
  .strict();

export type ExecutionFilters = z.input<typeof listSchema>;
export type EventFilters = z.input<typeof eventsSchema>;

function dayStart(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
/** The end of a day, exclusive: midnight of the next. */
function dayAfter(value: string): Date {
  const date = dayStart(value);
  date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

export class AiAgentExecutionService {
  // --- the runtime's interface ------------------------------------------

  /**
   * Register a task. Creates a `queued` execution unless the agent may not take
   * one (planned, disabled, paused). Calling it again with the same `taskId` is
   * safe: it returns the execution already made.
   */
  async createTask(
    actor: Actor,
    params: unknown,
  ): Promise<{ executionId: string; created: boolean }> {
    requireAgentRuntime(actor);
    const input = parseOrFail(
      createSchema,
      params,
      "Send agentKey and description (and optionally taskId, trigger, intendedOutcome, inputSummary).",
    );

    return db().transaction(async (tx) => {
      const agent = await findAgentByKey(tx, input.agentKey);
      const acceptance = agentAcceptsTasks(agent);
      if (!acceptance.ok) throw refusal(acceptance.reason);

      const [row] = await tx
        .insert(aiAgentExecutions)
        .values({
          agentId: agent.id,
          taskId: input.taskId ?? null,
          triggerKind: input.trigger?.kind ?? "api",
          triggerRef: redactSummary(input.trigger?.ref, LIMITS.taskId),
          taskDescription: redactSummary(
            input.description,
            LIMITS.description,
          )!,
          intendedOutcome: redactSummary(
            input.intendedOutcome,
            LIMITS.description,
          ),
          inputSummary: redactSummary(input.inputSummary, LIMITS.summary),
        })
        .onConflictDoNothing()
        .returning({ id: aiAgentExecutions.id });

      if (!row) {
        // Same agent, same task, first attempt: already registered.
        const [existing] = await tx
          .select({ id: aiAgentExecutions.id })
          .from(aiAgentExecutions)
          .where(
            and(
              eq(aiAgentExecutions.agentId, agent.id),
              eq(aiAgentExecutions.taskId, input.taskId ?? ""),
              eq(aiAgentExecutions.attempt, 1),
            ),
          );
        if (!existing) throw conflict("Could not register this task.");
        return { executionId: existing.id, created: false };
      }

      await recordEvent(tx, {
        agentId: agent.id,
        executionId: row.id,
        type: "task.created",
        summary: input.description,
        data: { taskId: input.taskId ?? null, trigger: input.trigger ?? null },
      });
      return { executionId: row.id, created: true };
    });
  }

  /** queued -> running. A paused or disabled agent leaves it queued. */
  async start(
    actor: Actor,
    executionId: string,
    params: unknown = {},
  ): Promise<ExecutionSignal> {
    requireAgentRuntime(actor);
    const input = parseOrFail(startSchema, params, "Invalid start report.");
    return this.mutate(executionId, async (tx, execution, agent) => {
      assertTransition(execution.status, "running");
      const acceptance = agentAcceptsTasks(agent);
      if (!acceptance.ok && acceptance.reason !== "not_implemented") {
        throw refusal(acceptance.reason);
      }
      await tx
        .update(aiAgentExecutions)
        .set({
          status: "running",
          startedAt: sql`now()`,
          currentStep: redactSummary(input.currentStep, LIMITS.step),
          nextStep: redactSummary(input.nextStep, LIMITS.step),
        })
        .where(eq(aiAgentExecutions.id, execution.id));
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: execution.id,
        type: "task.started",
        summary: input.currentStep ?? "Started.",
      });
    });
  }

  /**
   * A progress report. Each field is stored only if the agent sent it: omit
   * `nextStep` and none is shown, send `null` to clear it. There is no
   * percentage unless `progress` carries real numbers.
   */
  async progress(
    actor: Actor,
    executionId: string,
    params: unknown,
  ): Promise<ExecutionSignal> {
    requireAgentRuntime(actor);
    const input = parseOrFail(
      progressSchema,
      params,
      "Invalid progress report.",
    );
    return this.mutate(executionId, async (tx, execution, agent) => {
      if (execution.status !== "running") {
        throw conflict(
          "Progress can only be reported while the execution is running.",
          {
            reason: "not_running",
            status: execution.status,
          },
        );
      }
      const set: Partial<typeof aiAgentExecutions.$inferInsert> = {};
      if (input.currentStep !== undefined) {
        set.currentStep = redactSummary(input.currentStep, LIMITS.step);
      }
      if (input.nextStep !== undefined) {
        set.nextStep = redactSummary(input.nextStep, LIMITS.step);
      }
      if (input.lastAction !== undefined) {
        set.lastAction = redactSummary(input.lastAction, LIMITS.step);
      }
      if (input.progress !== undefined) {
        set.progressCurrent = input.progress?.current ?? null;
        set.progressTotal = input.progress?.total ?? null;
      }
      if (input.waitingOn !== undefined) {
        set.waitingOn = input.waitingOn;
        set.waitingDetail =
          input.waitingOn === null
            ? null
            : redactSummary(input.waitingDetail, LIMITS.step);
      }
      if (Object.keys(set).length > 0) {
        await tx
          .update(aiAgentExecutions)
          .set(set)
          .where(eq(aiAgentExecutions.id, execution.id));
      }
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: execution.id,
        type: "task.progress",
        summary: input.message,
      });
    });
  }

  /**
   * The agent says it is about to use a tool. A tool outside the agent's
   * permitted list is refused AND the refusal is logged. Says whether the tool
   * will need an approval, so the agent asks before, not after.
   */
  async requestTool(
    actor: Actor,
    executionId: string,
    params: unknown,
  ): Promise<{ requiresApproval: boolean; signal: ExecutionSignal }> {
    requireAgentRuntime(actor);
    const input = parseOrFail(
      toolRequestSchema,
      params,
      "Invalid tool request.",
    );

    // The refusal must be logged even though it throws, so it is written
    // outside the transaction that the throw would roll back.
    const permitted = await this.isPermitted(executionId, input.toolKey);
    if (!permitted.ok) {
      await recordEvent(db(), {
        agentId: permitted.agentId,
        executionId,
        type: "tool.requested",
        toolKey: input.toolKey,
        integration: input.integration,
        outcome: "failure",
        summary: `Refused: ${input.toolKey} is not in this agent's permitted tools.`,
      });
      throw forbidden("This agent is not permitted to use that tool.");
    }

    let needs = false;
    const signal = await this.mutate(
      executionId,
      async (tx, execution, agent) => {
        assertRunning(execution);
        needs = requiresApproval(agent.approvalActions, input.toolKey);
        await tx
          .update(aiAgentExecutions)
          .set({
            waitingOn: "tool",
            waitingDetail: redactSummary(input.toolKey, LIMITS.step),
            lastAction: redactSummary(
              `Requested ${input.toolKey}`,
              LIMITS.step,
            ),
          })
          .where(eq(aiAgentExecutions.id, execution.id));
        await recordEvent(tx, {
          agentId: agent.id,
          executionId: execution.id,
          type: "tool.requested",
          toolKey: input.toolKey,
          integration: input.integration,
          summary: input.summary ?? `Requested ${input.toolKey}.`,
          data: { requiresApproval: needs, input: input.input },
        });
      },
    );
    return { requiresApproval: needs, signal };
  }

  /**
   * Record that a tool RAN, and how it went.
   *
   * A sensitive tool cannot be recorded as executed without the approval that
   * was spent for it: the approval must belong to this execution and this
   * action, must be `consumed`, and must not already be attached to a result.
   */
  async completeTool(
    actor: Actor,
    executionId: string,
    params: unknown,
  ): Promise<ExecutionSignal> {
    requireAgentRuntime(actor);
    const input = parseOrFail(toolResultSchema, params, "Invalid tool result.");

    return this.mutate(executionId, async (tx, execution, agent) => {
      assertRunning(execution);
      if (!agent.permittedTools.includes(input.toolKey)) {
        throw forbidden("This agent is not permitted to use that tool.");
      }
      if (requiresApproval(agent.approvalActions, input.toolKey)) {
        if (!input.approvalId) {
          throw forbidden(
            "A sensitive action cannot be recorded without its approval.",
          );
        }
        const [spent] = await tx
          .update(aiAgentApprovals)
          .set({ outcome: input.outcome })
          .where(
            and(
              eq(aiAgentApprovals.id, input.approvalId),
              eq(aiAgentApprovals.executionId, execution.id),
              eq(aiAgentApprovals.actionKey, input.toolKey),
              eq(aiAgentApprovals.status, "consumed"),
              sql`${aiAgentApprovals.outcome} IS NULL`,
            ),
          )
          .returning({ id: aiAgentApprovals.id });
        if (!spent) {
          throw forbidden(
            "That approval was not spent for this action, or already has a result.",
          );
        }
      }
      await tx
        .update(aiAgentExecutions)
        .set({
          waitingOn: null,
          waitingDetail: null,
          lastAction: redactSummary(
            `${input.toolKey}: ${input.outcome}`,
            LIMITS.step,
          ),
        })
        .where(eq(aiAgentExecutions.id, execution.id));
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: execution.id,
        type: "tool.executed",
        toolKey: input.toolKey,
        integration: input.integration,
        outcome: input.outcome,
        summary:
          input.summary ??
          `${input.toolKey} ${input.outcome === "success" ? "succeeded" : "failed"}.`,
        data: { approvalId: input.approvalId ?? null, output: input.output },
      });
    });
  }

  /**
   * Run a tool through the gate. THE safe way to act: it checks the tool is
   * permitted, spends the approval first when one is needed (and does not run
   * `action` if it cannot), runs `action`, and records exactly what happened,
   * success or failure, before rethrowing a failure.
   */
  async runTool<T>(
    actor: Actor,
    executionId: string,
    params: {
      toolKey: string;
      approvalId?: string;
      integration?: string;
      summary?: string;
      input?: unknown;
    },
    action: () => Promise<T>,
  ): Promise<T> {
    requireAgentRuntime(actor);
    const request = await this.requestTool(actor, executionId, {
      toolKey: params.toolKey,
      integration: params.integration,
      summary: params.summary,
      input: params.input,
    });

    let approvalId: string | undefined;
    if (request.requiresApproval) {
      if (!params.approvalId) {
        throw forbidden("This action needs an approved request first.");
      }
      // Spent BEFORE the action runs: a crash after this wastes an approval, a
      // crash before it would have let the action run twice.
      const spent = await approvals.consume(actor, {
        executionId,
        actionKey: params.toolKey,
        approvalId: params.approvalId,
      });
      approvalId = spent.approvalId;
    }

    try {
      const result = await action();
      await this.completeTool(actor, executionId, {
        toolKey: params.toolKey,
        outcome: "success",
        integration: params.integration,
        approvalId,
      });
      return result;
    } catch (error) {
      await this.completeTool(actor, executionId, {
        toolKey: params.toolKey,
        outcome: "failure",
        integration: params.integration,
        // Cut to the report limit: a long driver message must not replace the
        // failure it describes with a validation error.
        summary:
          `Failed: ${error instanceof Error ? error.message : "unknown error"}`.slice(
            0,
            480,
          ),
        approvalId,
      });
      throw error;
    }
  }

  /** Ask for a person's approval. The execution waits; nothing sensitive runs yet. */
  async requestApproval(
    actor: Actor,
    executionId: string,
    params: unknown,
  ): Promise<{ approvalId: string; signal: ExecutionSignal }> {
    requireAgentRuntime(actor);
    const input = parseOrFail(
      approvalRequestSchema,
      params,
      "Invalid approval request.",
    );

    let approvalId = "";
    const signal = await this.mutate(
      executionId,
      async (tx, execution, agent) => {
        assertTransition(execution.status, "waiting_approval");
        if (!agent.permittedTools.includes(input.actionKey)) {
          throw forbidden("This agent is not permitted to use that tool.");
        }
        const [created] = await tx
          .insert(aiAgentApprovals)
          .values({
            agentId: agent.id,
            executionId: execution.id,
            actionKey: input.actionKey,
            description: redactSummary(input.description, LIMITS.description)!,
            payloadSummary: redactSummary(input.payloadSummary, LIMITS.summary),
            expiresAt: sql`now() + make_interval(mins => ${input.ttlMinutes})`,
          })
          .onConflictDoNothing()
          .returning({ id: aiAgentApprovals.id });
        if (!created) {
          throw conflict(
            "An approval for this action is already open for this execution.",
          );
        }
        approvalId = created.id;
        await tx
          .update(aiAgentExecutions)
          .set({
            status: "waiting_approval",
            waitingOn: "approval",
            waitingDetail: redactSummary(input.description, LIMITS.step),
          })
          .where(eq(aiAgentExecutions.id, execution.id));
        await recordEvent(tx, {
          agentId: agent.id,
          executionId: execution.id,
          type: "approval.requested",
          toolKey: input.actionKey,
          summary: input.description,
          data: { approvalId, actionKey: input.actionKey },
        });
      },
    );
    return { approvalId, signal };
  }

  /**
   * After an administrator decides, the agent asks where it stands. Approved:
   * back to running. Pending: stays waiting. Rejected or cancelled: the agent is
   * told, and ends the execution itself (`fail` or `acknowledgeCancel`).
   */
  async resumeAfterApproval(
    actor: Actor,
    executionId: string,
    approvalId: string,
  ): Promise<{
    decision: "approved" | "rejected" | "cancelled" | "pending" | "expired";
  }> {
    requireAgentRuntime(actor);
    assertUuid(approvalId, "Approval");
    let decision:
      "approved" | "rejected" | "cancelled" | "pending" | "expired" = "pending";
    await this.mutate(executionId, async (tx, execution, agent) => {
      const [approval] = await tx
        .select()
        .from(aiAgentApprovals)
        .where(
          and(
            eq(aiAgentApprovals.id, approvalId),
            eq(aiAgentApprovals.executionId, execution.id),
          ),
        );
      if (!approval) throw notFound("Approval not found.");

      if (approval.status === "pending") {
        decision =
          approval.expiresAt.getTime() <= Date.now() ? "expired" : "pending";
        return;
      }
      if (approval.status === "rejected" || approval.status === "cancelled") {
        decision = approval.status;
        return;
      }
      decision = "approved";
      if (execution.status === "waiting_approval") {
        await tx
          .update(aiAgentExecutions)
          .set({ status: "running", waitingOn: null, waitingDetail: null })
          .where(eq(aiAgentExecutions.id, execution.id));
        await recordEvent(tx, {
          agentId: agent.id,
          executionId: execution.id,
          type: "task.progress",
          summary: `Approval received for ${approval.actionKey}. Resuming.`,
        });
      }
    });
    return { decision };
  }

  async succeed(
    actor: Actor,
    executionId: string,
    params: unknown = {},
  ): Promise<void> {
    requireAgentRuntime(actor);
    const input = parseOrFail(succeedSchema, params, "Invalid result.");
    await this.mutate(executionId, async (tx, execution, agent) => {
      assertTransition(execution.status, "succeeded");
      await finish(tx, execution, agent, "succeeded", {
        outputSummary: redactSummary(input.outputSummary, LIMITS.summary),
        ...usageColumns(input.usage),
      });
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: execution.id,
        type: "task.succeeded",
        outcome: "success",
        summary: input.outputSummary ?? "Completed.",
      });
    });
  }

  /** Record a failure. The error is required and is redacted before it is stored. */
  async fail(
    actor: Actor,
    executionId: string,
    params: unknown,
  ): Promise<void> {
    requireAgentRuntime(actor);
    const input = parseOrFail(failSchema, params, "Send { error: string }.");
    const error = redactSummary(input.error, LIMITS.error) ?? "Unknown error.";
    await this.mutate(executionId, async (tx, execution, agent) => {
      assertTransition(execution.status, "failed");
      await finish(tx, execution, agent, "failed", {
        errorSummary: error,
        ...usageColumns(input.usage),
      });
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: execution.id,
        type: "task.failed",
        outcome: "failure",
        summary: error,
        data: { attempt: execution.attempt },
      });
    });
  }

  /** The agent confirms it has stopped, after a cancel request (or on its own accord). */
  async acknowledgeCancel(
    actor: Actor,
    executionId: string,
    params: unknown = {},
  ): Promise<void> {
    requireAgentRuntime(actor);
    const input = parseOrFail(
      cancelAckSchema,
      params,
      "Invalid cancel acknowledgement.",
    );
    await this.mutate(executionId, async (tx, execution, agent) => {
      assertTransition(execution.status, "cancelled");
      await finish(tx, execution, agent, "cancelled", {});
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: execution.id,
        type: "task.cancelled",
        summary: input.summary ?? "Stopped at the administrator's request.",
      });
    });
  }

  // --- administrator actions --------------------------------------------

  /**
   * Ask for an execution to stop.
   *
   * A task that has not started is cancelled on the spot: nothing is running, so
   * that is safe and true. Anything started is only FLAGGED, and the reply says
   * so: the agent must acknowledge it, and an action already under way is not
   * stopped by this.
   */
  async requestCancel(
    actor: Actor,
    executionId: string,
  ): Promise<{
    outcome: "cancelled" | "cancel_requested" | "already_requested";
  }> {
    const admin = requireAgentAdmin(actor);
    assertUuid(executionId, "Execution");

    return db().transaction(async (tx) => {
      const { execution, agent } = await lock(tx, executionId);
      if (isTerminalExecution(execution.status)) {
        throw conflict("This execution has already finished.", {
          reason: "already_finished",
          status: execution.status,
        });
      }
      if (execution.status === "queued") {
        await finish(tx, execution, agent, "cancelled", {});
        await recordEvent(tx, {
          agentId: agent.id,
          executionId: execution.id,
          type: "task.cancelled",
          actorUserId: admin.userId,
          summary: "Cancelled by an administrator before it started.",
        });
        return { outcome: "cancelled" as const };
      }
      if (execution.cancelRequestedAt)
        return { outcome: "already_requested" as const };

      await tx
        .update(aiAgentExecutions)
        .set({
          cancelRequestedAt: sql`now()`,
          cancelRequestedByUserId: admin.userId,
        })
        .where(eq(aiAgentExecutions.id, execution.id));
      await recordEvent(tx, {
        agentId: agent.id,
        executionId: execution.id,
        type: "task.cancel_requested",
        actorUserId: admin.userId,
        summary:
          "Cancellation requested. The agent has not stopped yet: it must acknowledge, and an action already under way is not undone.",
      });
      return { outcome: "cancel_requested" as const };
    });
  }

  /**
   * Retry a failed execution as a NEW attempt (the failed row is kept as it was).
   * An administrator or the runtime may. Bounded by `MAX_ATTEMPTS`.
   */
  async retry(
    actor: Actor,
    executionId: string,
  ): Promise<{ executionId: string; attempt: number }> {
    const admin = actor.kind === "user" ? requireAgentAdmin(actor) : null;
    if (!admin) requireAgentRuntime(actor);
    assertUuid(executionId, "Execution");

    return db().transaction(async (tx) => {
      const { execution, agent } = await lock(tx, executionId);
      if (execution.status !== "failed") {
        throw conflict("Only a failed execution can be retried.", {
          reason: "not_failed",
          status: execution.status,
        });
      }
      if (execution.attempt >= MAX_ATTEMPTS) {
        throw conflict(`This task has already had ${MAX_ATTEMPTS} attempts.`, {
          reason: "max_attempts",
        });
      }
      const acceptance = agentAcceptsTasks(agent);
      if (!acceptance.ok) throw refusal(acceptance.reason);

      const [existing] = await tx
        .select({ id: aiAgentExecutions.id })
        .from(aiAgentExecutions)
        .where(eq(aiAgentExecutions.retryOfExecutionId, execution.id));
      if (existing) {
        throw conflict("This execution has already been retried.", {
          reason: "already_retried",
          executionId: existing.id,
        });
      }

      const [created] = await tx
        .insert(aiAgentExecutions)
        .values({
          agentId: execution.agentId,
          taskId: execution.taskId,
          triggerKind: execution.triggerKind,
          triggerRef: execution.triggerRef,
          taskDescription: execution.taskDescription,
          intendedOutcome: execution.intendedOutcome,
          inputSummary: execution.inputSummary,
          attempt: execution.attempt + 1,
          retryOfExecutionId: execution.id,
        })
        .returning({
          id: aiAgentExecutions.id,
          attempt: aiAgentExecutions.attempt,
        });

      await recordEvent(tx, {
        agentId: agent.id,
        executionId: created.id,
        type: "task.retried",
        actorUserId: admin?.userId ?? null,
        summary: `Retry of a failed attempt (attempt ${created.attempt}).`,
        data: { retryOf: execution.id, previousError: execution.errorSummary },
      });
      return { executionId: created.id, attempt: created.attempt };
    });
  }

  // --- reads (administrators) -------------------------------------------

  async list(
    actor: Actor,
    filters: unknown = {},
  ): Promise<Page<ExecutionSummary>> {
    requireAgentMonitoringReader(actor);
    const f = parseOrFail(listSchema, filters, "Invalid filter.");

    const conditions = [];
    if (f.agent) conditions.push(eq(aiAgents.key, f.agent));
    if (f.status) conditions.push(eq(aiAgentExecutions.status, f.status));
    if (f.from)
      conditions.push(gte(aiAgentExecutions.createdAt, dayStart(f.from)));
    if (f.to) conditions.push(lt(aiAgentExecutions.createdAt, dayAfter(f.to)));
    if (f.eventType) {
      conditions.push(
        exists(
          db()
            .select({ one: sql`1` })
            .from(aiAgentEvents)
            .where(
              and(
                eq(aiAgentEvents.executionId, aiAgentExecutions.id),
                eq(aiAgentEvents.type, f.eventType),
              ),
            ),
        ),
      );
    }
    if (f.q) {
      const like = `%${escapeLike(f.q)}%`;
      conditions.push(
        or(
          ilike(aiAgentExecutions.taskDescription, like),
          ilike(aiAgentExecutions.taskId, like),
          ilike(aiAgentExecutions.errorSummary, like),
          sql`${aiAgentExecutions.id}::text LIKE ${`${escapeLike(f.q.toLowerCase())}%`}`,
        )!,
      );
    }
    const where = conditions.length ? and(...conditions) : undefined;

    const [{ total }] = await db()
      .select({ total: count() })
      .from(aiAgentExecutions)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentExecutions.agentId))
      .where(where);

    const rows = await db()
      .select({
        e: aiAgentExecutions,
        agentKey: aiAgents.key,
        agentNameEn: aiAgents.nameEn,
        agentNameAr: aiAgents.nameAr,
        stalled: stalledSql(),
      })
      .from(aiAgentExecutions)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentExecutions.agentId))
      .where(where)
      .orderBy(desc(aiAgentExecutions.createdAt), desc(aiAgentExecutions.id))
      .limit(f.pageSize)
      .offset((f.page - 1) * f.pageSize);

    return {
      items: rows.map((row) => summarize(row.e, row)),
      total,
      page: f.page,
      pageSize: f.pageSize,
    };
  }

  async get(actor: Actor, executionId: string): Promise<ExecutionDetail> {
    requireAgentMonitoringReader(actor);
    assertUuid(executionId, "Execution");

    const [row] = await db()
      .select({
        e: aiAgentExecutions,
        agentKey: aiAgents.key,
        agentNameEn: aiAgents.nameEn,
        agentNameAr: aiAgents.nameAr,
        stalled: stalledSql(),
      })
      .from(aiAgentExecutions)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentExecutions.agentId))
      .where(eq(aiAgentExecutions.id, executionId));
    if (!row) throw notFound("Execution not found.");

    const [events, approvalRows, retries] = await Promise.all([
      db()
        .select({ event: aiAgentEvents, actor: users.email })
        .from(aiAgentEvents)
        .leftJoin(users, eq(users.id, aiAgentEvents.actorUserId))
        .where(eq(aiAgentEvents.executionId, executionId))
        .orderBy(aiAgentEvents.seq),
      db()
        .select({
          id: aiAgentApprovals.id,
          actionKey: aiAgentApprovals.actionKey,
          status: aiAgentApprovals.status,
          description: aiAgentApprovals.description,
        })
        .from(aiAgentApprovals)
        .where(eq(aiAgentApprovals.executionId, executionId))
        .orderBy(aiAgentApprovals.requestedAt),
      // Every attempt of this task, found by following the retry links both
      // ways (a task may have no task id, so the links are the truth).
      db().execute<{
        id: string;
        attempt: number;
        status: AiExecutionStatus;
      }>(sql`
        WITH RECURSIVE earlier AS (
          SELECT id, retry_of_execution_id, attempt, status
            FROM ai_agent_executions WHERE id = ${executionId}
          UNION ALL
          SELECT e.id, e.retry_of_execution_id, e.attempt, e.status
            FROM ai_agent_executions e JOIN earlier ON e.id = earlier.retry_of_execution_id
        ), later AS (
          SELECT id, retry_of_execution_id, attempt, status
            FROM ai_agent_executions WHERE id = ${executionId}
          UNION ALL
          SELECT e.id, e.retry_of_execution_id, e.attempt, e.status
            FROM ai_agent_executions e JOIN later ON e.retry_of_execution_id = later.id
        )
        SELECT DISTINCT id, attempt, status FROM (
          SELECT id, attempt, status FROM earlier
          UNION SELECT id, attempt, status FROM later
        ) chain ORDER BY attempt
      `),
    ]);

    const e = row.e;
    const timeline = events.map((r) => toTimeline(r.event, r.actor));
    return {
      ...summarize(e, row),
      intendedOutcome: e.intendedOutcome,
      lastAction: e.lastAction,
      progress:
        e.progressCurrent !== null && e.progressTotal !== null
          ? { current: e.progressCurrent, total: e.progressTotal }
          : null,
      waitingDetail: e.waitingDetail,
      inputSummary: e.inputSummary,
      outputSummary: e.outputSummary,
      triggerRef: e.triggerRef,
      usage:
        e.inputTokens !== null && e.outputTokens !== null
          ? {
              inputTokens: e.inputTokens,
              outputTokens: e.outputTokens,
              estimatedCostMicroUsd: e.estimatedCostMicroUsd,
              source: e.usageSource,
            }
          : null,
      timeline,
      approvals: approvalRows,
      toolsRequested: unique(
        timeline
          .filter((t) => t.type === "tool.requested" && t.outcome !== "failure")
          .map((t) => t.toolKey!),
      ),
      toolsExecuted: timeline
        .filter((t) => t.type === "tool.executed")
        .map((t) => ({ toolKey: t.toolKey!, outcome: t.outcome! })),
      retries: [...retries].filter((r) => r.id !== executionId),
    };
  }

  /** The activity feed: events across agents, newest first, with filters. */
  async listEvents(
    actor: Actor,
    filters: unknown = {},
  ): Promise<
    Page<
      TimelineEvent & {
        agentKey: string;
        agentNameEn: string;
        agentNameAr: string;
        executionId: string | null;
      }
    >
  > {
    requireAgentMonitoringReader(actor);
    const f = parseOrFail(eventsSchema, filters, "Invalid filter.");

    const conditions = [];
    if (f.agent) conditions.push(eq(aiAgents.key, f.agent));
    if (f.eventType) conditions.push(eq(aiAgentEvents.type, f.eventType));
    if (f.from)
      conditions.push(gte(aiAgentEvents.occurredAt, dayStart(f.from)));
    if (f.to) conditions.push(lt(aiAgentEvents.occurredAt, dayAfter(f.to)));
    const where = conditions.length ? and(...conditions) : undefined;

    const [{ total }] = await db()
      .select({ total: count() })
      .from(aiAgentEvents)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentEvents.agentId))
      .where(where);

    const rows = await db()
      .select({
        event: aiAgentEvents,
        actor: users.email,
        agentKey: aiAgents.key,
        agentNameEn: aiAgents.nameEn,
        agentNameAr: aiAgents.nameAr,
      })
      .from(aiAgentEvents)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentEvents.agentId))
      .leftJoin(users, eq(users.id, aiAgentEvents.actorUserId))
      .where(where)
      .orderBy(desc(aiAgentEvents.seq))
      .limit(f.pageSize)
      .offset((f.page - 1) * f.pageSize);

    return {
      items: rows.map((r) => ({
        ...toTimeline(r.event, r.actor),
        agentKey: r.agentKey,
        agentNameEn: r.agentNameEn,
        agentNameAr: r.agentNameAr,
        executionId: r.event.executionId,
      })),
      total,
      page: f.page,
      pageSize: f.pageSize,
    };
  }

  // --- internals --------------------------------------------------------

  /** Lock the execution, run `work`, and hand back the signal for the runtime. */
  private async mutate(
    executionId: string,
    work: (tx: Tx, execution: ExecutionRow, agent: AgentRow) => Promise<void>,
  ): Promise<ExecutionSignal> {
    assertUuid(executionId, "Execution");
    return db().transaction(async (tx) => {
      const { execution, agent } = await lock(tx, executionId);
      await work(tx, execution, agent);
      const [fresh] = await tx
        .select({
          cancelRequestedAt: aiAgentExecutions.cancelRequestedAt,
        })
        .from(aiAgentExecutions)
        .where(eq(aiAgentExecutions.id, executionId));
      const current = await findAgentById(tx, agent.id);
      return {
        cancelRequested: fresh?.cancelRequestedAt != null,
        agentControl: current.controlState,
        agentDisabled: current.implementationStatus === "disabled",
      };
    });
  }

  private async isPermitted(
    executionId: string,
    toolKey: string,
  ): Promise<{ ok: true } | { ok: false; agentId: string }> {
    assertUuid(executionId, "Execution");
    const [row] = await db()
      .select({
        agentId: aiAgents.id,
        permitted: aiAgents.permittedTools,
      })
      .from(aiAgentExecutions)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentExecutions.agentId))
      .where(eq(aiAgentExecutions.id, executionId));
    if (!row) throw notFound("Execution not found.");
    return row.permitted.includes(toolKey)
      ? { ok: true }
      : { ok: false, agentId: row.agentId };
  }
}

// --- helpers --------------------------------------------------------------

async function lock(
  tx: Tx,
  executionId: string,
): Promise<{ execution: ExecutionRow; agent: AgentRow }> {
  const [execution] = await tx
    .select()
    .from(aiAgentExecutions)
    .where(eq(aiAgentExecutions.id, executionId))
    .for("update");
  if (!execution) throw notFound("Execution not found.");
  const agent = await findAgentById(tx, execution.agentId);
  return { execution, agent };
}

function assertTransition(
  from: AiExecutionStatus,
  to: AiExecutionStatus,
): void {
  if (!canTransitionExecution(from, to)) {
    throw conflict(`An execution that is ${from} cannot become ${to}.`, {
      reason: "invalid_transition",
      from,
      to,
    });
  }
}

function assertRunning(execution: ExecutionRow): void {
  if (execution.status !== "running") {
    throw conflict(
      "This can only be reported while the execution is running.",
      {
        reason: "not_running",
        status: execution.status,
      },
    );
  }
}

/** Move an execution to a terminal state and do everything that follows from it. */
async function finish(
  tx: Tx,
  execution: ExecutionRow,
  agent: AgentRow,
  status: "succeeded" | "failed" | "cancelled",
  extra: Partial<typeof aiAgentExecutions.$inferInsert>,
): Promise<void> {
  await tx
    .update(aiAgentExecutions)
    .set({
      ...extra,
      status,
      finishedAt: sql`now()`,
      waitingOn: null,
      waitingDetail: null,
      nextStep: null,
    })
    .where(eq(aiAgentExecutions.id, execution.id));
  // What it was waiting for no longer matters. Withdrawn by the system, recorded.
  const withdrawn = await approvals.cancelOpenForExecution(
    tx,
    execution.id,
    `The execution ${status} before this was used.`,
  );
  if (withdrawn > 0) {
    await recordEvent(tx, {
      agentId: agent.id,
      executionId: execution.id,
      type: "approval.decided",
      summary: `${withdrawn} open approval(s) withdrawn: the execution ${status}.`,
    });
  }
  // The backend has now seen this execution end: confirm a requested pause.
  await settlePauseIfIdle(tx, agent.id);
}

function usageColumns(
  usage: z.infer<typeof usageSchema> | undefined,
): Partial<typeof aiAgentExecutions.$inferInsert> {
  if (!usage) return {};
  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    estimatedCostMicroUsd: usage.estimatedCostMicroUsd ?? null,
    usageSource: usage.source,
  };
}

function refusal(reason: "not_implemented" | "disabled" | "paused") {
  const message = {
    not_implemented:
      "This agent is planned or in development and has no runtime to take tasks.",
    disabled: "This agent is disabled and accepts no new tasks.",
    paused: "This agent is paused and accepts no new tasks.",
  }[reason];
  return conflict(message, { reason });
}

function stalledSql() {
  return sql<boolean>`(${aiAgentExecutions.status} = 'running' AND ${aiAgentExecutions.lastEventAt} < now() - make_interval(mins => ${STALL_AFTER_MINUTES}))`;
}

function summarize(
  e: ExecutionRow,
  names: {
    agentKey: string;
    agentNameEn: string;
    agentNameAr: string;
    stalled: boolean;
  },
): ExecutionSummary {
  return {
    id: e.id,
    agentKey: names.agentKey,
    agentNameEn: names.agentNameEn,
    agentNameAr: names.agentNameAr,
    taskId: e.taskId,
    taskDescription: e.taskDescription,
    status: e.status,
    attempt: e.attempt,
    retryOfExecutionId: e.retryOfExecutionId,
    triggerKind: e.triggerKind,
    createdAt: e.createdAt,
    startedAt: e.startedAt,
    finishedAt: e.finishedAt,
    lastEventAt: e.lastEventAt,
    currentStep: e.currentStep,
    nextStep: e.nextStep,
    waitingOn: e.waitingOn,
    errorSummary: e.errorSummary,
    cancelRequestedAt: e.cancelRequestedAt,
    stalled: names.stalled,
  };
}

function toTimeline(
  event: typeof aiAgentEvents.$inferSelect,
  actor: string | null,
): TimelineEvent {
  return {
    seq: event.seq,
    type: event.type,
    occurredAt: event.occurredAt,
    summary: event.summary,
    toolKey: event.toolKey,
    integration: event.integration,
    outcome: event.outcome,
    actor,
    data: event.data,
  };
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}
