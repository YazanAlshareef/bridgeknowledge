import { and, count, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { dailyTokenLimit, modelConfigured } from "@/server/ai";
import { startOfUtcDay } from "@/server/ai/gateway";
import type { Actor } from "@/server/auth/context";
import { requireAgentMonitoringReader } from "@/server/auth/ai-agent-access";
import { db } from "@/server/db/client";
import { aiModelUsage, projectBlockers } from "@/server/db/schema";
import {
  FINDING_STATUSES,
  deriveWorkerStatus,
  type FindingSeverity,
  type WorkerStatus,
} from "@/server/domain/agent-runtime";

import { parseOrFail } from "./ai-agent-shared";

import { AgentFindingService, type FindingRow } from "./agent-finding.service";
import {
  AgentJobService,
  type JobRow,
  type JobSummary,
  type RuntimeSettings,
  type ScheduleRow,
  type WorkerHealth,
} from "./agent-jobs.service";

/**
 * Everything the runtime page shows, read in one place (D-0046). Each figure is
 * a count or a row from the database; nothing here is estimated, defaulted to
 * a healthy-looking value, or kept in memory. An empty table is reported as
 * empty, a worker that never ticked as `never_run`.
 */

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("pause"),
    reason: z.string().trim().max(300).nullish(),
  }),
  z.object({ action: z.literal("resume") }),
  z.object({
    action: z.literal("limits"),
    maxConcurrentJobs: z.number().int().min(1).max(10),
    maxConcurrentPerAgent: z.number().int().min(1).max(5),
  }),
  z.object({ action: z.literal("cancel_job"), id: z.string().max(64) }),
  z.object({ action: z.literal("retry_job"), id: z.string().max(64) }),
  z.object({
    action: z.literal("schedule"),
    key: z.string().min(1).max(120),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal("run_schedule"),
    key: z.string().min(1).max(120),
  }),
  z.object({
    action: z.literal("finding"),
    id: z.string().max(64),
    status: z.enum(FINDING_STATUSES),
  }),
]);

export interface ModelUsageToday {
  /** Calls the provider answered. */
  calls: number;
  /** Calls that failed or were refused, for any reason. */
  failed: number;
  inputTokens: number;
  outputTokens: number;
  /** Null when no price is configured: cost is "not estimated", not zero. */
  costMicroUsd: number | null;
}

export interface RuntimeOverview {
  now: Date;
  settings: RuntimeSettings;
  worker: {
    status: WorkerStatus;
    lastTickAt: Date | null;
    workers: WorkerHealth[];
  };
  jobs: JobSummary;
  recentJobs: JobRow[];
  schedules: ScheduleRow[];
  findings: {
    counts: Record<FindingSeverity, number>;
    open: FindingRow[];
  };
  openBlockers: number;
  model: {
    configured: boolean;
    /** The limit in force: the configured one, or the built-in default. */
    dailyTokenLimit: number;
    dailyTokenLimitIsDefault: boolean;
    today: ModelUsageToday;
  };
}

export class AgentRuntimeOverviewService {
  constructor(
    private readonly jobs = new AgentJobService(),
    private readonly findings = new AgentFindingService(),
  ) {}

  async overview(
    actor: Actor,
    now: Date = new Date(),
  ): Promise<RuntimeOverview> {
    requireAgentMonitoringReader(actor);

    const [
      settings,
      workers,
      jobs,
      recentJobs,
      schedules,
      counts,
      open,
      blockers,
      usage,
    ] = await Promise.all([
      this.jobs.getSettings(),
      this.jobs.workerHealth(actor),
      this.jobs.summary(actor, now),
      this.jobs.list(actor, { limit: 30 }),
      this.jobs.listSchedules(actor),
      this.findings.openCounts(actor),
      this.findings.list(actor, { limit: 50 }),
      db()
        .select({ n: count() })
        .from(projectBlockers)
        .where(
          inArray(projectBlockers.status, [
            "open",
            "workaround_available",
            "waiting_for_owner",
            "waiting_for_provider",
          ]),
        ),
      this.usageToday(now),
    ]);

    const lastTickAt = workers[0]?.lastTickAt ?? null;
    return {
      now,
      settings,
      worker: {
        status: deriveWorkerStatus(lastTickAt, now),
        lastTickAt,
        workers,
      },
      jobs,
      recentJobs,
      schedules,
      findings: {
        counts,
        open: open.filter(
          (f) => f.status === "open" || f.status === "acknowledged",
        ),
      },
      openBlockers: blockers[0]?.n ?? 0,
      model: {
        configured: modelConfigured(),
        dailyTokenLimit: dailyTokenLimit().limit,
        dailyTokenLimitIsDefault: dailyTokenLimit().isDefault,
        today: usage,
      },
    };
  }

  /**
   * An administrator's control action on the runtime. One validated union, so
   * the route has no logic of its own. Every branch re-checks the actor in the
   * service it calls; this method adds none of its own authority.
   */
  async act(actor: Actor, params: unknown): Promise<{ ok: true }> {
    // Before the body is read (found by the route-guard test).
    requireAgentMonitoringReader(actor);
    const input = parseOrFail(
      actionSchema,
      params,
      "Unknown or invalid action.",
    );
    switch (input.action) {
      case "pause":
        await this.jobs.setPaused(actor, true, input.reason ?? null);
        break;
      case "resume":
        await this.jobs.setPaused(actor, false);
        break;
      case "limits":
        await this.jobs.setLimits(actor, {
          maxConcurrentJobs: input.maxConcurrentJobs,
          maxConcurrentPerAgent: input.maxConcurrentPerAgent,
        });
        break;
      case "cancel_job":
        await this.jobs.cancel(actor, input.id);
        break;
      case "retry_job":
        await this.jobs.retry(actor, input.id);
        break;
      case "schedule":
        await this.jobs.setScheduleEnabled(actor, input.key, input.enabled);
        break;
      case "run_schedule":
        await this.jobs.runScheduleNow(actor, input.key);
        break;
      case "finding":
        await this.findings.setStatus(actor, input.id, input.status);
        break;
    }
    return { ok: true };
  }

  private async usageToday(now: Date): Promise<ModelUsageToday> {
    const since = startOfUtcDay(now);
    const [row] = await db()
      .select({
        calls: sql<number>`count(*) filter (where ${aiModelUsage.outcome} = 'ok')::int`,
        failed: sql<number>`count(*) filter (where ${aiModelUsage.outcome} <> 'ok')::int`,
        input: sql<string>`coalesce(sum(${aiModelUsage.inputTokens}), 0)`,
        output: sql<string>`coalesce(sum(${aiModelUsage.outputTokens}), 0)`,
        cost: sql<string | null>`sum(${aiModelUsage.estimatedCostMicroUsd})`,
      })
      .from(aiModelUsage)
      .where(
        and(
          gte(aiModelUsage.createdAt, since),
          eq(aiModelUsage.provider, "gemini"),
        ),
      );
    return {
      calls: row?.calls ?? 0,
      failed: row?.failed ?? 0,
      inputTokens: Number(row?.input ?? 0),
      outputTokens: Number(row?.output ?? 0),
      costMicroUsd:
        row?.cost === null || row?.cost === undefined ? null : Number(row.cost),
    };
  }
}
