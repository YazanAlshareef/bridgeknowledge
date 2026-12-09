import { and, count, desc, eq, inArray, lt, lte, sql } from "drizzle-orm";

import { serverEnv } from "@/lib/env";
import { modelConfigured } from "@/server/ai";
import type { Actor } from "@/server/auth/context";
import { requireAgentMonitoringReader } from "@/server/auth/ai-agent-access";
import { db } from "@/server/db/client";
import {
  aiAgentFindings,
  aiAgentJobs,
  aiAgentSchedules,
  aiRuntimeSettings,
  aiWorkerHeartbeats,
} from "@/server/db/schema";
import { deriveWorkerStatus } from "@/server/domain/agent-runtime";
import {
  assessAgentWatch,
  countOverdueSchedules,
  type WatchInput,
  type WatchLevel,
  type WatchVerdict,
} from "@/server/domain/agent-watch";

export interface AgentWatch extends WatchVerdict {
  now: Date;
  lastTickAt: Date | null;
}

/**
 * The agent watch (D-0074): is anything actually processing the agents' work?
 *
 * Read straight from the runtime tables: the last heartbeat, the pause switch,
 * the job queue, the schedules and open high findings. Nothing is cached or
 * defaulted to a healthy value. Two readers:
 *
 * - `forAdmin` gives an administrator the verdict and every reason.
 * - `publicStatus` gives an uptime monitor one word and nothing else, the same
 *   way `/api/v1/health` reports only pass or fail.
 */
export class AgentWatchService {
  async forAdmin(actor: Actor, now: Date = new Date()): Promise<AgentWatch> {
    requireAgentMonitoringReader(actor);
    return this.collect(now);
  }

  async publicStatus(now: Date = new Date()): Promise<{ status: WatchLevel }> {
    const watch = await this.collect(now);
    return { status: watch.level };
  }

  private async collect(now: Date): Promise<AgentWatch> {
    const [heartbeat, settings, expired, oldest, schedules, high] =
      await Promise.all([
        db()
          .select({ at: aiWorkerHeartbeats.lastTickAt })
          .from(aiWorkerHeartbeats)
          .orderBy(desc(aiWorkerHeartbeats.lastTickAt))
          .limit(1),
        db()
          .select({ paused: aiRuntimeSettings.paused })
          .from(aiRuntimeSettings)
          .limit(1),
        db()
          .select({ n: count() })
          .from(aiAgentJobs)
          .where(
            and(
              eq(aiAgentJobs.status, "running"),
              lt(aiAgentJobs.lockedUntil, now),
            ),
          ),
        db()
          .select({ at: sql<string | null>`min(${aiAgentJobs.runAt})` })
          .from(aiAgentJobs)
          .where(
            and(eq(aiAgentJobs.status, "queued"), lte(aiAgentJobs.runAt, now)),
          ),
        db()
          .select({
            enabled: aiAgentSchedules.enabled,
            nextRunAt: aiAgentSchedules.nextRunAt,
          })
          .from(aiAgentSchedules),
        db()
          .select({ n: count() })
          .from(aiAgentFindings)
          .where(
            and(
              eq(aiAgentFindings.severity, "high"),
              inArray(aiAgentFindings.status, ["open", "acknowledged"]),
            ),
          ),
      ]);

    const lastTickAt = heartbeat[0]?.at ?? null;
    const oldestAt = oldest[0]?.at ? new Date(oldest[0].at) : null;
    const input: WatchInput = {
      agentsEnabled: serverEnv().AI_AGENTS_ENABLED,
      modelConfigured: modelConfigured(),
      paused: settings[0]?.paused ?? false,
      worker: deriveWorkerStatus(lastTickAt, now),
      expiredLeases: expired[0]?.n ?? 0,
      oldestDueAgeSeconds: oldestAt
        ? Math.max(0, Math.floor((now.getTime() - oldestAt.getTime()) / 1000))
        : null,
      overdueSchedules: countOverdueSchedules(schedules, now),
      highFindings: high[0]?.n ?? 0,
    };
    return { now, lastTickAt, ...assessAgentWatch(input) };
  }
}
