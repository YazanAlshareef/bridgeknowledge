import type { WorkerStatus } from "./agent-runtime";

/**
 * The agent watch (D-0074): one verdict on whether the agents are actually
 * working, worked out from figures the runtime already records. Pure: callers
 * pass `now` and the figures, so every combination is unit tested.
 *
 * - `off`: the deployment has the agents switched off (D-0059). Not an alarm;
 *   the reasons still list anything that would stop them once switched on.
 * - `down`: the agents are on but nothing is processing their work.
 * - `attention`: work is being processed, but something needs a person.
 * - `ok`: nothing above.
 */

export const WATCH_LEVELS = ["ok", "attention", "down", "off"] as const;
export type WatchLevel = (typeof WATCH_LEVELS)[number];

export const WATCH_REASON_CODES = [
  "agents_off",
  "worker_never_run",
  "worker_stopped",
  "worker_delayed",
  "paused",
  "jobs_stuck",
  "backlog",
  "schedules_overdue",
  "model_missing",
  "high_findings",
] as const;
export type WatchReasonCode = (typeof WATCH_REASON_CODES)[number];

export interface WatchReason {
  code: WatchReasonCode;
  /** The level this reason alone would set, were the agents on. */
  level: Exclude<WatchLevel, "ok" | "off">;
  /** How many, for the reasons that count something. */
  count?: number;
}

export interface WatchVerdict {
  level: WatchLevel;
  reasons: WatchReason[];
}

export const WATCH_LIMITS = {
  /** Queued work older than this means the worker is not keeping up. */
  backlogSeconds: 30 * 60,
  /** A schedule this far past its due time is overdue, not merely late. */
  scheduleGraceSeconds: 15 * 60,
} as const;

export interface WatchInput {
  agentsEnabled: boolean;
  modelConfigured: boolean;
  paused: boolean;
  worker: WorkerStatus;
  /** Running jobs whose lease ran out: a worker died mid-job. */
  expiredLeases: number;
  oldestDueAgeSeconds: number | null;
  overdueSchedules: number;
  highFindings: number;
}

/** Enabled schedules whose next run is more than the grace period past. */
export function countOverdueSchedules(
  schedules: readonly { enabled: boolean; nextRunAt: Date }[],
  now: Date,
): number {
  const cutoff = now.getTime() - WATCH_LIMITS.scheduleGraceSeconds * 1000;
  return schedules.filter((s) => s.enabled && s.nextRunAt.getTime() < cutoff)
    .length;
}

export function assessAgentWatch(input: WatchInput): WatchVerdict {
  const reasons: WatchReason[] = [];

  if (input.worker === "never_run")
    reasons.push({ code: "worker_never_run", level: "down" });
  if (input.worker === "stopped")
    reasons.push({ code: "worker_stopped", level: "down" });
  if (input.worker === "delayed")
    reasons.push({ code: "worker_delayed", level: "attention" });
  if (input.paused) reasons.push({ code: "paused", level: "attention" });
  if (input.expiredLeases > 0)
    reasons.push({
      code: "jobs_stuck",
      level: "attention",
      count: input.expiredLeases,
    });
  if (
    input.oldestDueAgeSeconds !== null &&
    input.oldestDueAgeSeconds > WATCH_LIMITS.backlogSeconds
  )
    reasons.push({ code: "backlog", level: "attention" });
  if (input.overdueSchedules > 0)
    reasons.push({
      code: "schedules_overdue",
      level: "attention",
      count: input.overdueSchedules,
    });
  if (!input.modelConfigured)
    reasons.push({ code: "model_missing", level: "attention" });
  if (input.highFindings > 0)
    reasons.push({
      code: "high_findings",
      level: "attention",
      count: input.highFindings,
    });

  if (!input.agentsEnabled) {
    return {
      level: "off",
      reasons: [{ code: "agents_off", level: "down" }, ...reasons],
    };
  }
  const level: WatchLevel = reasons.some((r) => r.level === "down")
    ? "down"
    : reasons.length > 0
      ? "attention"
      : "ok";
  return { level, reasons };
}

/** What a monitor is told: 503 only when the agents are on and down. */
export function watchHttpStatus(level: WatchLevel): 200 | 503 {
  return level === "down" ? 503 : 200;
}
