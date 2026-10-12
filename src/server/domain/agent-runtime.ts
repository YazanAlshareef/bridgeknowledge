/**
 * The agent runtime's pure rules (D-0046): job states, retry timing, schedule
 * slots and the limits every job is held to. No database, no clock of its own:
 * callers pass `now`, so every rule is testable and a reviewer can read it.
 */

export const JOB_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const JOB_TERMINAL: readonly JobStatus[] = [
  "succeeded",
  "failed",
  "cancelled",
];

export function isTerminalJob(status: JobStatus): boolean {
  return JOB_TERMINAL.includes(status);
}

export const JOB_LIMITS = {
  /** Serialised payload size. A job carries a pointer, never a document. */
  payloadBytes: 8000,
  summary: 500,
  error: 1000,
  maxAttempts: 10,
  minTimeoutSeconds: 5,
  maxTimeoutSeconds: 900,
  defaultTimeoutSeconds: 60,
  defaultMaxAttempts: 3,
} as const;

export const SCHEDULE_LIMITS = {
  minIntervalSeconds: 60,
  maxIntervalSeconds: 30 * 24 * 60 * 60,
} as const;

/** `kind` and schedule keys: lower-case, dots, dashes and underscores. */
export const JOB_KIND_PATTERN = /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/;

/**
 * Seconds to wait before attempt `attempt + 1`, after `attempt` failed.
 * Exponential from 30 s, capped at 15 minutes, so a broken dependency is not
 * hammered and a transient one is retried soon.
 */
export function retryDelaySeconds(failedAttempts: number): number {
  const n = Math.max(1, Math.floor(failedAttempts));
  return Math.min(15 * 60, 30 * 2 ** (n - 1));
}

export function nextRetryAt(now: Date, failedAttempts: number): Date {
  return new Date(now.getTime() + retryDelaySeconds(failedAttempts) * 1000);
}

/** Whether a failed attempt may be tried again. */
export function canRetry(attempts: number, maxAttempts: number): boolean {
  return attempts < maxAttempts;
}

/**
 * The slot a schedule is running for: its due time, as seconds since the epoch.
 * Two workers that both see the same schedule due compute the same slot, and a
 * unique index on it makes the second insert a no-op. That, not luck, is what
 * stops a schedule running twice.
 */
export function scheduleSlot(scheduleKey: string, dueAt: Date): string {
  return `${scheduleKey}@${Math.floor(dueAt.getTime() / 1000)}`;
}

/**
 * When a schedule runs next. Counted from the slot that just ran, not from
 * now, so a late tick does not drift the cadence; if the platform was down for
 * several intervals it skips ahead to the next future slot and runs ONCE, never
 * a burst of catch-up runs.
 */
export function nextScheduleRun(
  dueAt: Date,
  intervalSeconds: number,
  now: Date,
): Date {
  const step = intervalSeconds * 1000;
  const behind = now.getTime() - dueAt.getTime();
  const skipped = behind >= 0 ? Math.floor(behind / step) + 1 : 1;
  return new Date(dueAt.getTime() + skipped * step);
}

/**
 * How many more jobs may start. `running` counts only jobs with a live lease,
 * so a crashed worker's job does not hold a slot forever.
 */
export function startableSlots(input: {
  running: number;
  runningForAgent: number;
  maxConcurrent: number;
  maxConcurrentPerAgent: number;
  /** False for a system job, which has no agent cap. */
  agentScoped: boolean;
}): number {
  const globalFree = Math.max(0, input.maxConcurrent - input.running);
  if (!input.agentScoped) return globalFree;
  const agentFree = Math.max(
    0,
    input.maxConcurrentPerAgent - input.runningForAgent,
  );
  return Math.min(globalFree, agentFree);
}

export const WORKER_STATUSES = [
  "never_run",
  "healthy",
  "delayed",
  "stopped",
] as const;
export type WorkerStatus = (typeof WORKER_STATUSES)[number];

/**
 * Whether background work is actually being processed, from the last tick
 * alone. A scheduler that ticks every five minutes is `healthy` while the last
 * tick is under 15 minutes old; up to 2 hours it is `delayed` (GitHub may defer
 * a scheduled run); beyond that it is `stopped`. A deployment whose only
 * scheduler is a once-a-day cron is therefore `stopped` most of the day, which
 * is the truth: it does not process work continuously.
 */
export function deriveWorkerStatus(
  lastTickAt: Date | null,
  now: Date,
): WorkerStatus {
  if (!lastTickAt) return "never_run";
  const age = now.getTime() - lastTickAt.getTime();
  if (age <= 15 * 60 * 1000) return "healthy";
  if (age <= 2 * 60 * 60 * 1000) return "delayed";
  return "stopped";
}

/** Constant-time string comparison for a shared secret. */
export function safeEqual(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export const FINDING_SEVERITIES = ["info", "low", "medium", "high"] as const;
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

export const FINDING_STATUSES = [
  "open",
  "acknowledged",
  "resolved",
  "dismissed",
] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

export const BLOCKER_CATEGORIES = [
  "credential",
  "integration",
  "legal",
  "business",
  "data",
  "infrastructure",
  "decision",
] as const;
export type BlockerCategory = (typeof BLOCKER_CATEGORIES)[number];

export const BLOCKER_STATUSES = [
  "open",
  "workaround_available",
  "waiting_for_owner",
  "waiting_for_provider",
  "resolved",
  "not_applicable",
] as const;
export type BlockerStatus = (typeof BLOCKER_STATUSES)[number];

/** What a blocker stops. A blocker can stop several. */
export const BLOCKER_BLOCKS = [
  "development",
  "testing",
  "integration",
  "production",
] as const;
export type BlockerBlocks = (typeof BLOCKER_BLOCKS)[number];

export function isOpenBlocker(status: BlockerStatus): boolean {
  return status !== "resolved" && status !== "not_applicable";
}
