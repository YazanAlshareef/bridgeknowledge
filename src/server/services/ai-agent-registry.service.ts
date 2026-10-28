import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  lt,
  max,
  sql,
} from "drizzle-orm";
import { z } from "zod";

import { serverEnv } from "@/lib/env";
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
} from "@/server/db/schema";
import { toolListClashes } from "@/server/domain/agent-org";
import {
  AI_EXECUTION_IN_FLIGHT,
  PLANNED_AI_AGENTS,
  agentAcceptsTasks,
  deriveRuntimeStatus,
  type AiAgentControlState,
  type AiAgentEventType,
  type AiAgentImplementationStatus,
  type AiAgentRuntimeStatus,
  type AiExecutionStatus,
} from "@/server/domain/ai-agents";
import { conflict, notFound } from "@/server/errors";
import {
  LIMITS,
  findAgentByKey,
  parseOrFail,
  recordEvent,
  zText,
  zToolKey,
  type DbLike,
} from "@/server/services/ai-agent-shared";

/** A run with no report for this long is called stalled, not running fine. */
export const STALL_AFTER_MINUTES = 15;
/** A pending approval this old is flagged: someone should have looked by now. */
export const STALE_APPROVAL_HOURS = 24;

export interface AiAgentSummary {
  id: string;
  key: string;
  nameEn: string;
  nameAr: string;
  purposeEn: string;
  purposeAr: string;
  implementationStatus: AiAgentImplementationStatus;
  controlState: AiAgentControlState;
  /** Derived from executions. `null` means "not running": nothing is attached. */
  runtimeStatus: AiAgentRuntimeStatus | null;
  /** In-flight executions, by status. */
  inFlight: Record<"queued" | "running" | "waiting_approval", number>;
  pendingApprovals: number;
  failuresLast24h: number;
  lastActivityAt: Date | null;
  lastSuccessAt: Date | null;
  /** The newest running or waiting execution, if any. */
  currentTask: {
    executionId: string;
    description: string;
    currentStep: string | null;
  } | null;
}

export interface AiAgentWarning {
  kind:
    | "stalled"
    | "cancel_unacknowledged"
    | "pause_pending"
    | "approval_waiting_long"
    | "repeated_failures";
  executionId?: string;
  detail: string;
}

export interface AiAgentDetail extends AiAgentSummary {
  responsibilitiesEn: string[];
  responsibilitiesAr: string[];
  permittedTools: string[];
  integrations: string[];
  approvalActions: string[];
  runtimeLabel: string | null;
  connectedAt: Date | null;
  pauseRequestedAt: Date | null;
  pausedAt: Date | null;
  disabledAt: Date | null;
  /** Why it will not take a new task right now, if it will not. */
  refusal: "not_implemented" | "disabled" | "paused" | null;
  recentErrors: {
    executionId: string;
    message: string;
    at: Date;
    attempt: number;
  }[];
  warnings: AiAgentWarning[];
}

export interface AiAgentOverview {
  /** The newest event's order number. The live view compares it to know if anything is new. */
  latestSeq: number;
  total: number;
  /** An agent counted once, in the first of these that fits. */
  counts: {
    running: number;
    idleOrWaiting: number;
    needsApproval: number;
    failedOrPaused: number;
    notRunning: number;
  };
  byImplementation: Record<AiAgentImplementationStatus, number>;
  pendingApprovals: number;
  recentActivity: ActivityRow[];
  /** False unless AI_AGENTS_ENABLED=true (D-0059). The page says so. */
  inProcessAgentsEnabled: boolean;
}

export interface ActivityRow {
  seq: number;
  occurredAt: Date;
  type: AiAgentEventType;
  agentKey: string;
  agentNameEn: string;
  agentNameAr: string;
  executionId: string | null;
  summary: string | null;
  outcome: "success" | "failure" | null;
}

/**
 * What the Control Room shows. With the in-process agents switched off,
 * `connected` is not true of anything running now (a row may be left from when
 * they were on), so it reads `implemented`: code exists, nothing is attached.
 * The stored value is untouched; turning the setting on shows it again.
 */
function shownImplementation(
  stored: AiAgentImplementationStatus,
): AiAgentImplementationStatus {
  return stored === "connected" && !serverEnv().AI_AGENTS_ENABLED
    ? "implemented"
    : stored;
}

const controlSchema = z
  .object({ action: z.enum(["pause", "resume", "disable", "enable"]) })
  .strict();

const configSchema = z
  .object({
    permittedTools: z.array(zToolKey).max(100).optional(),
    integrations: z.array(zText(LIMITS.key)).max(100).optional(),
    approvalActions: z.array(zToolKey).max(100).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Send at least one field.");

const statusSchema = z
  .object({ status: z.enum(["planned", "in_development", "implemented"]) })
  .strict();

const runtimeSchema = z
  .object({ label: zText(LIMITS.key).optional() })
  .strict();

export class AiAgentRegistryService {
  /**
   * Make sure the eight planned agents exist. Idempotent: it inserts a missing
   * key and leaves a current row alone, so an administrator's configuration
   * survives. The one exception is a row made from an OLDER `definitionVersion`
   * than the code now ships: its lists (responsibilities, tools, integrations,
   * approval actions) are brought up to date once, and an event records it.
   * Called before the first read in any environment, so a fresh database and
   * production both bootstrap themselves.
   */
  async ensurePlanned(actor: Actor): Promise<void> {
    requireAgentMonitoringReader(actor);
    const known = await db()
      .select({
        key: aiAgents.key,
        definitionVersion: aiAgents.definitionVersion,
      })
      .from(aiAgents)
      .where(
        inArray(
          aiAgents.key,
          PLANNED_AI_AGENTS.map((agent) => agent.key),
        ),
      );
    const have = new Map(known.map((row) => [row.key, row.definitionVersion]));

    const missing = PLANNED_AI_AGENTS.filter((agent) => !have.has(agent.key));
    if (missing.length > 0) {
      await db()
        .insert(aiAgents)
        .values(
          missing.map((agent) => ({
            key: agent.key,
            nameEn: agent.nameEn,
            nameAr: agent.nameAr,
            purposeEn: agent.purposeEn,
            purposeAr: agent.purposeAr,
            responsibilitiesEn: [...agent.responsibilitiesEn],
            responsibilitiesAr: [...agent.responsibilitiesAr],
            implementationStatus: agent.implementationStatus,
            definitionVersion: agent.definitionVersion,
            permittedTools: [...agent.permittedTools],
            integrations: [...agent.integrations],
            approvalActions: [...agent.approvalActions],
          })),
        )
        .onConflictDoNothing({ target: aiAgents.key });
    }

    // A newer definition in code brings an older row up to date, once, and says so.
    for (const agent of PLANNED_AI_AGENTS) {
      const version = have.get(agent.key);
      if (version === undefined || version >= agent.definitionVersion) continue;
      await db().transaction(async (tx) => {
        const [updated] = await tx
          .update(aiAgents)
          .set({
            responsibilitiesEn: [...agent.responsibilitiesEn],
            responsibilitiesAr: [...agent.responsibilitiesAr],
            permittedTools: [...agent.permittedTools],
            integrations: [...agent.integrations],
            approvalActions: [...agent.approvalActions],
            definitionVersion: agent.definitionVersion,
            updatedAt: sql`now()`,
          })
          .where(
            and(
              eq(aiAgents.key, agent.key),
              lt(aiAgents.definitionVersion, agent.definitionVersion),
            ),
          )
          .returning({ id: aiAgents.id });
        if (!updated) return; // another request did it first
        await recordEvent(tx, {
          agentId: updated.id,
          type: "agent.config_changed",
          summary: `Definition updated from version ${version} to ${agent.definitionVersion}.`,
          data: {
            from: version,
            to: agent.definitionVersion,
            permittedTools: [...agent.permittedTools],
          },
        });
      });
    }
  }

  async list(actor: Actor): Promise<AiAgentSummary[]> {
    requireAgentMonitoringReader(actor);
    await this.ensurePlanned(actor);
    const agents = await db()
      .select()
      .from(aiAgents)
      .orderBy(aiAgents.createdAt, aiAgents.key);
    return this.summaries(agents);
  }

  async get(actor: Actor, key: string): Promise<AiAgentDetail> {
    requireAgentMonitoringReader(actor);
    await this.ensurePlanned(actor);
    const agent = await findAgentByKey(db(), key);
    const [summary] = await this.summaries([agent]);
    const warnings = await this.warnings(agent.id, agent.controlState, summary);
    const errors = await db()
      .select({
        executionId: aiAgentExecutions.id,
        message: aiAgentExecutions.errorSummary,
        at: aiAgentExecutions.finishedAt,
        attempt: aiAgentExecutions.attempt,
      })
      .from(aiAgentExecutions)
      .where(
        and(
          eq(aiAgentExecutions.agentId, agent.id),
          eq(aiAgentExecutions.status, "failed"),
        ),
      )
      .orderBy(desc(aiAgentExecutions.finishedAt))
      .limit(10);

    return {
      ...summary,
      responsibilitiesEn: agent.responsibilitiesEn,
      responsibilitiesAr: agent.responsibilitiesAr,
      permittedTools: agent.permittedTools,
      integrations: agent.integrations,
      approvalActions: agent.approvalActions,
      runtimeLabel: agent.runtimeLabel,
      connectedAt: agent.connectedAt,
      pauseRequestedAt: agent.pauseRequestedAt,
      pausedAt: agent.pausedAt,
      disabledAt: agent.disabledAt,
      refusal: (() => {
        const result = agentAcceptsTasks(agent);
        return result.ok ? null : result.reason;
      })(),
      recentErrors: errors.flatMap((row) =>
        row.message && row.at
          ? [
              {
                executionId: row.executionId,
                message: row.message,
                at: row.at,
                attempt: row.attempt,
              },
            ]
          : [],
      ),
      warnings,
    };
  }

  /** The dashboard's numbers and its recent activity. Cheap enough to poll. */
  async overview(actor: Actor, recentLimit = 15): Promise<AiAgentOverview> {
    requireAgentMonitoringReader(actor);
    const agents = await this.list(actor);

    const counts = {
      running: 0,
      idleOrWaiting: 0,
      needsApproval: 0,
      failedOrPaused: 0,
      notRunning: 0,
    };
    const byImplementation = Object.fromEntries(
      ["planned", "in_development", "implemented", "connected", "disabled"].map(
        (status) => [status, 0],
      ),
    ) as Record<AiAgentImplementationStatus, number>;

    for (const agent of agents) {
      byImplementation[agent.implementationStatus] += 1;
      switch (agent.runtimeStatus) {
        case "running":
          counts.running += 1;
          break;
        case "waiting_for_approval":
          counts.needsApproval += 1;
          break;
        case "failed":
        case "paused":
          counts.failedOrPaused += 1;
          break;
        case "idle":
        case "succeeded":
          counts.idleOrWaiting += 1;
          break;
        default:
          counts.notRunning += 1;
      }
    }

    const [{ latest }] = await db()
      .select({ latest: max(aiAgentEvents.seq) })
      .from(aiAgentEvents);
    const [{ pending }] = await db()
      .select({ pending: count() })
      .from(aiAgentApprovals)
      .where(
        and(
          eq(aiAgentApprovals.status, "pending"),
          sql`${aiAgentApprovals.expiresAt} > now()`,
        ),
      );

    const recent = await db()
      .select({
        seq: aiAgentEvents.seq,
        occurredAt: aiAgentEvents.occurredAt,
        type: aiAgentEvents.type,
        agentKey: aiAgents.key,
        agentNameEn: aiAgents.nameEn,
        agentNameAr: aiAgents.nameAr,
        executionId: aiAgentEvents.executionId,
        summary: aiAgentEvents.summary,
        outcome: aiAgentEvents.outcome,
      })
      .from(aiAgentEvents)
      .innerJoin(aiAgents, eq(aiAgents.id, aiAgentEvents.agentId))
      .orderBy(desc(aiAgentEvents.seq))
      .limit(recentLimit);

    return {
      latestSeq: latest ?? 0,
      total: agents.length,
      counts,
      byImplementation,
      pendingApprovals: pending,
      recentActivity: recent,
      inProcessAgentsEnabled: serverEnv().AI_AGENTS_ENABLED,
    };
  }

  /**
   * An administrator's pause, resume, disable or enable.
   *
   * Nothing here stops work that is already running: an in-flight execution is
   * the agent's to finish or acknowledge. So `pause` first says `pause_requested`
   * and only becomes `paused` once the backend has seen the last in-flight
   * execution end (`settlePauseIfIdle`), and the reply says which happened.
   */
  async control(
    actor: Actor,
    key: string,
    params: unknown,
  ): Promise<{ agent: AiAgentSummary; outcome: ControlOutcome }> {
    const admin = requireAgentAdmin(actor);
    const { action } = parseOrFail(
      controlSchema,
      params,
      'Send { "action": "pause" | "resume" | "disable" | "enable" }.',
    );

    const outcome = await db().transaction(async (tx) => {
      // Locked so two controls cannot interleave.
      const [agent] = await tx
        .select()
        .from(aiAgents)
        .where(eq(aiAgents.key, key))
        .for("update");
      if (!agent) throw notFound("Agent not found.");
      const eventBase = {
        agentId: agent.id,
        actorUserId: admin.userId,
      } as const;
      const inFlight = await countInFlight(tx, agent.id);

      switch (action) {
        case "pause": {
          if (agent.controlState !== "active") {
            throw conflict("This agent is already paused or pausing.");
          }
          if (agent.implementationStatus === "disabled") {
            throw conflict(
              "A disabled agent cannot be paused. Enable it first.",
            );
          }
          if (inFlight === 0) {
            await tx
              .update(aiAgents)
              .set({
                controlState: "paused",
                pausedAt: sql`now()`,
                pauseRequestedAt: sql`now()`,
                updatedAt: sql`now()`,
              })
              .where(eq(aiAgents.id, agent.id));
            await recordEvent(tx, {
              ...eventBase,
              type: "agent.paused",
              summary: "Paused by an administrator. Nothing was running.",
            });
            return "paused" as const;
          }
          await tx
            .update(aiAgents)
            .set({
              controlState: "pause_requested",
              pauseRequestedAt: sql`now()`,
              updatedAt: sql`now()`,
            })
            .where(eq(aiAgents.id, agent.id));
          await recordEvent(tx, {
            ...eventBase,
            type: "agent.pause_requested",
            summary: `Pause requested. ${inFlight} execution(s) are still in progress and cannot be stopped from here; the agent is paused once they finish.`,
            data: { inFlight },
          });
          return "pause_requested" as const;
        }
        case "resume": {
          if (agent.controlState === "active") {
            throw conflict("This agent is not paused.");
          }
          await tx
            .update(aiAgents)
            .set({
              controlState: "active",
              pausedAt: null,
              pauseRequestedAt: null,
              updatedAt: sql`now()`,
            })
            .where(eq(aiAgents.id, agent.id));
          await recordEvent(tx, {
            ...eventBase,
            type: "agent.resumed",
            summary: "Resumed by an administrator.",
          });
          return "resumed" as const;
        }
        case "disable": {
          if (agent.implementationStatus === "disabled") {
            throw conflict("This agent is already disabled.");
          }
          await tx
            .update(aiAgents)
            .set({
              previousImplementationStatus: agent.implementationStatus,
              implementationStatus: "disabled",
              disabledAt: sql`now()`,
              updatedAt: sql`now()`,
            })
            .where(eq(aiAgents.id, agent.id));
          await recordEvent(tx, {
            ...eventBase,
            type: "agent.disabled",
            summary:
              inFlight > 0
                ? `Disabled. It accepts no new tasks. ${inFlight} execution(s) already accepted are still in progress and are not stopped by this.`
                : "Disabled. It accepts no new tasks.",
            data: { inFlight },
          });
          return inFlight > 0
            ? ("disabled_work_in_flight" as const)
            : ("disabled" as const);
        }
        case "enable": {
          if (
            agent.implementationStatus !== "disabled" ||
            !agent.previousImplementationStatus
          ) {
            throw conflict("This agent is not disabled.");
          }
          await tx
            .update(aiAgents)
            .set({
              implementationStatus: agent.previousImplementationStatus,
              previousImplementationStatus: null,
              disabledAt: null,
              updatedAt: sql`now()`,
            })
            .where(eq(aiAgents.id, agent.id));
          await recordEvent(tx, {
            ...eventBase,
            type: "agent.enabled",
            summary: "Enabled by an administrator.",
          });
          return "enabled" as const;
        }
      }
    });

    const [summary] = await this.summaries([await findAgentByKey(db(), key)]);
    return { agent: summary, outcome };
  }

  /**
   * An administrator edits what an agent MAY use. This is policy: it does not
   * connect anything. Sensitive actions stay approval-gated whatever is saved.
   */
  async updateConfig(
    actor: Actor,
    key: string,
    params: unknown,
  ): Promise<AiAgentDetail> {
    const admin = requireAgentAdmin(actor);
    const input = parseOrFail(
      configSchema,
      params,
      "Send permittedTools, integrations and/or approvalActions as lists.",
    );

    await db().transaction(async (tx) => {
      const agent = await findAgentByKey(tx, key);
      // A tool cannot be both permitted and prohibited (D-0051); say so plainly
      // rather than let the database constraint surface as a server error.
      const clashes = toolListClashes(
        input.permittedTools ?? agent.permittedTools,
        agent.prohibitedActions,
      );
      if (clashes.length > 0) {
        throw conflict(
          `These are prohibited for this agent, so they cannot be permitted: ${clashes.join(", ")}.`,
        );
      }
      await tx
        .update(aiAgents)
        .set({ ...input, updatedAt: sql`now()` })
        .where(eq(aiAgents.id, agent.id));
      await recordEvent(tx, {
        agentId: agent.id,
        actorUserId: admin.userId,
        type: "agent.config_changed",
        summary: `Configuration changed: ${Object.keys(input).join(", ")}.`,
        data: input,
      });
    });
    return this.get(actor, key);
  }

  /**
   * Mark how far an agent has got: planned, in development or implemented.
   * `connected` is NOT settable here (only a runtime that reports can earn it)
   * and `disabled` has its own control.
   */
  async setImplementationStatus(
    actor: Actor,
    key: string,
    params: unknown,
  ): Promise<AiAgentDetail> {
    const admin = requireAgentAdmin(actor);
    const { status } = parseOrFail(
      statusSchema,
      params,
      'Send { "status": "planned" | "in_development" | "implemented" }.',
    );

    await db().transaction(async (tx) => {
      const agent = await findAgentByKey(tx, key);
      if (agent.implementationStatus === "connected") {
        throw conflict(
          "A connected agent has a live runtime. Disable it instead of changing its status.",
        );
      }
      if (agent.implementationStatus === "disabled") {
        throw conflict("Enable this agent before changing its status.");
      }
      await tx
        .update(aiAgents)
        .set({ implementationStatus: status, updatedAt: sql`now()` })
        .where(eq(aiAgents.id, agent.id));
      await recordEvent(tx, {
        agentId: agent.id,
        actorUserId: admin.userId,
        type: "agent.config_changed",
        summary: `Implementation status set to ${status}.`,
        data: { from: agent.implementationStatus, to: status },
      });
    });
    return this.get(actor, key);
  }

  /**
   * A runtime says it is attached. The only way an agent becomes `connected`,
   * and it needs a `system` actor: nothing a browser can call.
   */
  async registerRuntime(
    actor: Actor,
    key: string,
    params: unknown = {},
  ): Promise<void> {
    requireAgentRuntime(actor);
    const { label } = parseOrFail(
      runtimeSchema,
      params,
      "Invalid runtime label.",
    );

    await db().transaction(async (tx) => {
      const agent = await findAgentByKey(tx, key);
      if (agent.implementationStatus === "disabled") {
        throw conflict("This agent is disabled.");
      }
      const first = agent.implementationStatus !== "connected";
      await tx
        .update(aiAgents)
        .set({
          implementationStatus: "connected",
          connectedAt: agent.connectedAt ?? sql`now()`,
          runtimeLabel: label ?? agent.runtimeLabel,
          updatedAt: sql`now()`,
        })
        .where(eq(aiAgents.id, agent.id));
      if (first) {
        await recordEvent(tx, {
          agentId: agent.id,
          type: "agent.connected",
          summary: label
            ? `Runtime connected: ${label}.`
            : "Runtime connected.",
        });
      }
    });
  }

  // --- derived views -----------------------------------------------------

  private async summaries(
    agents: (typeof aiAgents.$inferSelect)[],
  ): Promise<AiAgentSummary[]> {
    if (agents.length === 0) return [];
    const ids = agents.map((agent) => agent.id);

    const [flight, finished, activity, success, current, approvals, failures] =
      await Promise.all([
        db()
          .select({
            agentId: aiAgentExecutions.agentId,
            status: aiAgentExecutions.status,
            n: count(),
          })
          .from(aiAgentExecutions)
          .where(
            and(
              inArray(aiAgentExecutions.agentId, ids),
              inArray(aiAgentExecutions.status, [...AI_EXECUTION_IN_FLIGHT]),
            ),
          )
          .groupBy(aiAgentExecutions.agentId, aiAgentExecutions.status),
        db()
          .selectDistinctOn([aiAgentExecutions.agentId], {
            agentId: aiAgentExecutions.agentId,
            status: aiAgentExecutions.status,
          })
          .from(aiAgentExecutions)
          .where(
            and(
              inArray(aiAgentExecutions.agentId, ids),
              isNotNull(aiAgentExecutions.finishedAt),
            ),
          )
          .orderBy(
            aiAgentExecutions.agentId,
            desc(aiAgentExecutions.finishedAt),
          ),
        db()
          .select({
            agentId: aiAgentEvents.agentId,
            at: max(aiAgentEvents.occurredAt),
          })
          .from(aiAgentEvents)
          .where(inArray(aiAgentEvents.agentId, ids))
          .groupBy(aiAgentEvents.agentId),
        db()
          .select({
            agentId: aiAgentExecutions.agentId,
            at: max(aiAgentExecutions.finishedAt),
          })
          .from(aiAgentExecutions)
          .where(
            and(
              inArray(aiAgentExecutions.agentId, ids),
              eq(aiAgentExecutions.status, "succeeded"),
            ),
          )
          .groupBy(aiAgentExecutions.agentId),
        db()
          .selectDistinctOn([aiAgentExecutions.agentId], {
            agentId: aiAgentExecutions.agentId,
            executionId: aiAgentExecutions.id,
            description: aiAgentExecutions.taskDescription,
            currentStep: aiAgentExecutions.currentStep,
          })
          .from(aiAgentExecutions)
          .where(
            and(
              inArray(aiAgentExecutions.agentId, ids),
              inArray(aiAgentExecutions.status, [
                "running",
                "waiting_approval",
              ]),
            ),
          )
          .orderBy(
            aiAgentExecutions.agentId,
            desc(aiAgentExecutions.startedAt),
          ),
        db()
          .select({ agentId: aiAgentApprovals.agentId, n: count() })
          .from(aiAgentApprovals)
          .where(
            and(
              inArray(aiAgentApprovals.agentId, ids),
              eq(aiAgentApprovals.status, "pending"),
              sql`${aiAgentApprovals.expiresAt} > now()`,
            ),
          )
          .groupBy(aiAgentApprovals.agentId),
        db()
          .select({ agentId: aiAgentExecutions.agentId, n: count() })
          .from(aiAgentExecutions)
          .where(
            and(
              inArray(aiAgentExecutions.agentId, ids),
              eq(aiAgentExecutions.status, "failed"),
              sql`${aiAgentExecutions.finishedAt} > now() - interval '24 hours'`,
            ),
          )
          .groupBy(aiAgentExecutions.agentId),
      ]);

    return agents.map((agent) => {
      const inFlight = { queued: 0, running: 0, waiting_approval: 0 };
      const statuses: AiExecutionStatus[] = [];
      for (const row of flight.filter((r) => r.agentId === agent.id)) {
        inFlight[row.status as keyof typeof inFlight] = row.n;
        for (let i = 0; i < row.n; i++) statuses.push(row.status);
      }
      const last = finished.find((r) => r.agentId === agent.id)?.status ?? null;
      const task = current.find((r) => r.agentId === agent.id);
      return {
        id: agent.id,
        key: agent.key,
        nameEn: agent.nameEn,
        nameAr: agent.nameAr,
        purposeEn: agent.purposeEn,
        purposeAr: agent.purposeAr,
        implementationStatus: shownImplementation(agent.implementationStatus),
        controlState: agent.controlState,
        runtimeStatus: deriveRuntimeStatus({
          implementationStatus: shownImplementation(agent.implementationStatus),
          controlState: agent.controlState,
          inFlight: statuses,
          lastFinished:
            last === "succeeded" || last === "failed" || last === "cancelled"
              ? last
              : null,
        }),
        inFlight,
        pendingApprovals: approvals.find((r) => r.agentId === agent.id)?.n ?? 0,
        failuresLast24h: failures.find((r) => r.agentId === agent.id)?.n ?? 0,
        lastActivityAt:
          activity.find((r) => r.agentId === agent.id)?.at ?? null,
        lastSuccessAt: success.find((r) => r.agentId === agent.id)?.at ?? null,
        currentTask: task
          ? {
              executionId: task.executionId,
              description: task.description,
              currentStep: task.currentStep,
            }
          : null,
      };
    });
  }

  private async warnings(
    agentId: string,
    controlState: AiAgentControlState,
    summary: AiAgentSummary,
  ): Promise<AiAgentWarning[]> {
    const warnings: AiAgentWarning[] = [];

    const stalled = await db()
      .select({ id: aiAgentExecutions.id, at: aiAgentExecutions.lastEventAt })
      .from(aiAgentExecutions)
      .where(
        and(
          eq(aiAgentExecutions.agentId, agentId),
          inArray(aiAgentExecutions.status, ["running"]),
          sql`${aiAgentExecutions.lastEventAt} < now() - make_interval(mins => ${STALL_AFTER_MINUTES})`,
        ),
      );
    for (const row of stalled) {
      warnings.push({
        kind: "stalled",
        executionId: row.id,
        detail: `No report for more than ${STALL_AFTER_MINUTES} minutes while marked running.`,
      });
    }

    const unacknowledged = await db()
      .select({ id: aiAgentExecutions.id })
      .from(aiAgentExecutions)
      .where(
        and(
          eq(aiAgentExecutions.agentId, agentId),
          isNotNull(aiAgentExecutions.cancelRequestedAt),
          inArray(aiAgentExecutions.status, ["running", "waiting_approval"]),
        ),
      );
    for (const row of unacknowledged) {
      warnings.push({
        kind: "cancel_unacknowledged",
        executionId: row.id,
        detail:
          "Cancellation was requested; the agent has not acknowledged it yet.",
      });
    }

    if (controlState === "pause_requested") {
      warnings.push({
        kind: "pause_pending",
        detail:
          "A pause was requested; work already in progress has not finished.",
      });
    }

    const [{ old }] = await db()
      .select({ old: count() })
      .from(aiAgentApprovals)
      .where(
        and(
          eq(aiAgentApprovals.agentId, agentId),
          eq(aiAgentApprovals.status, "pending"),
          sql`${aiAgentApprovals.requestedAt} < now() - make_interval(hours => ${STALE_APPROVAL_HOURS})`,
        ),
      );
    if (old > 0) {
      warnings.push({
        kind: "approval_waiting_long",
        detail: `${old} approval(s) have waited more than ${STALE_APPROVAL_HOURS} hours.`,
      });
    }

    if (summary.failuresLast24h >= 3) {
      warnings.push({
        kind: "repeated_failures",
        detail: `${summary.failuresLast24h} executions failed in the last 24 hours.`,
      });
    }
    return warnings;
  }
}

export type ControlOutcome =
  | "paused"
  | "pause_requested"
  | "resumed"
  | "disabled"
  | "disabled_work_in_flight"
  | "enabled";

export async function countInFlight(
  executor: DbLike,
  agentId: string,
): Promise<number> {
  const [{ n }] = await executor
    .select({ n: count() })
    .from(aiAgentExecutions)
    .where(
      and(
        eq(aiAgentExecutions.agentId, agentId),
        inArray(aiAgentExecutions.status, [...AI_EXECUTION_IN_FLIGHT]),
      ),
    );
  return n;
}

/**
 * If an administrator asked for a pause and the last in-flight execution has
 * just ended, the agent IS paused now: the backend has seen it stop. Called
 * from every code path that finishes an execution.
 */
export async function settlePauseIfIdle(
  executor: DbLike,
  agentId: string,
): Promise<boolean> {
  const [agent] = await executor
    .select({ controlState: aiAgents.controlState })
    .from(aiAgents)
    .where(eq(aiAgents.id, agentId))
    .for("update");
  if (!agent || agent.controlState !== "pause_requested") return false;
  if ((await countInFlight(executor, agentId)) > 0) return false;

  await executor
    .update(aiAgents)
    .set({
      controlState: "paused",
      pausedAt: sql`now()`,
      updatedAt: sql`now()`,
    })
    .where(eq(aiAgents.id, agentId));
  await recordEvent(executor, {
    agentId,
    type: "agent.paused",
    summary: "Paused: the last in-progress execution has finished.",
  });
  return true;
}
