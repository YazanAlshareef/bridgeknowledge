import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";

import type { Actor } from "@/server/auth/context";
import {
  requireAgentAdmin,
  requireAgentRuntime,
} from "@/server/auth/ai-agent-access";
import { db } from "@/server/db/client";
import {
  aiAgentJobs,
  aiAgentSchedules,
  aiAgents,
  aiRuntimeSettings,
  aiWorkerHeartbeats,
} from "@/server/db/schema";
import {
  JOB_KIND_PATTERN,
  JOB_LIMITS,
  SCHEDULE_LIMITS,
  canRetry,
  nextRetryAt,
  nextScheduleRun,
  scheduleSlot,
  startableSlots,
  type JobStatus,
} from "@/server/domain/agent-runtime";
import { conflict, notFound } from "@/server/errors";
import { redactSummary } from "@/server/security/redact";

import { assertUuid, parseOrFail } from "./ai-agent-shared";

/**
 * The durable job queue (D-0046). Everything a worker needs to know is a row:
 * what to run, who holds it, until when, how often it was tried. A process can
 * die at any line and the next tick finds the truth in Postgres.
 *
 * Claiming is serialised by a transaction-scoped advisory lock, so the
 * concurrency caps are exact (two workers cannot both see a free slot), and the
 * rows are locked `FOR UPDATE SKIP LOCKED` so a stuck transaction never blocks
 * the queue.
 */

export type JobRow = typeof aiAgentJobs.$inferSelect;
export type ScheduleRow = typeof aiAgentSchedules.$inferSelect;
export type RuntimeSettings = typeof aiRuntimeSettings.$inferSelect;

/** Held while a claim decides. Any constant; it only has to be the same everywhere. */
const CLAIM_LOCK_KEY = 71_040_461;

/** The runtime itself, or an administrator (401 if anonymous, 403 otherwise). */
/** A Postgres unique violation, which Drizzle wraps on the cause chain. */
function isUniqueViolation(error: unknown): boolean {
  for (
    let current: unknown = error;
    current && typeof current === "object";
    current = (current as { cause?: unknown }).cause
  ) {
    if ((current as { code?: string }).code === "23505") return true;
  }
  return false;
}

function requireRuntimeControl(actor: Actor): void {
  if (actor.kind === "system") return;
  requireAgentAdmin(actor);
}

/** Only the server's own worker. No person, an administrator included. */
function requireSystem(actor: Actor): void {
  requireAgentRuntime(actor);
}

const agentKeySchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(64);

const enqueueSchema = z
  .object({
    agentKey: agentKeySchema.nullish(),
    kind: z.string().max(120).regex(JOB_KIND_PATTERN),
    payload: z.record(z.string(), z.unknown()).default({}),
    priority: z.number().int().min(0).max(1000).default(100),
    runAt: z.date().optional(),
    dedupeKey: z.string().min(1).max(200).nullish(),
    maxAttempts: z
      .number()
      .int()
      .min(1)
      .max(JOB_LIMITS.maxAttempts)
      .default(JOB_LIMITS.defaultMaxAttempts),
    timeoutSeconds: z
      .number()
      .int()
      .min(JOB_LIMITS.minTimeoutSeconds)
      .max(JOB_LIMITS.maxTimeoutSeconds)
      .default(JOB_LIMITS.defaultTimeoutSeconds),
  })
  .strict();

export type EnqueueInput = z.input<typeof enqueueSchema>;

const scheduleSchema = z
  .object({
    key: z.string().max(120).regex(JOB_KIND_PATTERN),
    agentKey: agentKeySchema.nullish(),
    kind: z.string().max(120).regex(JOB_KIND_PATTERN),
    description: z.string().min(1).max(300),
    payload: z.record(z.string(), z.unknown()).default({}),
    intervalSeconds: z
      .number()
      .int()
      .min(SCHEDULE_LIMITS.minIntervalSeconds)
      .max(SCHEDULE_LIMITS.maxIntervalSeconds),
    timeoutSeconds: z
      .number()
      .int()
      .min(JOB_LIMITS.minTimeoutSeconds)
      .max(JOB_LIMITS.maxTimeoutSeconds)
      .default(JOB_LIMITS.defaultTimeoutSeconds),
    maxAttempts: z
      .number()
      .int()
      .min(1)
      .max(JOB_LIMITS.maxAttempts)
      .default(JOB_LIMITS.defaultMaxAttempts),
  })
  .strict();

export type ScheduleDefinition = z.input<typeof scheduleSchema>;

export interface JobFilters {
  status?: JobStatus;
  agentKey?: string;
  limit?: number;
}

export interface JobSummary {
  counts: Record<JobStatus, number>;
  /** Seconds the oldest due job has waited; null when nothing is due. */
  oldestDueAgeSeconds: number | null;
  /** Running jobs whose lease has expired: a worker stopped mid-job. */
  expiredLeases: number;
}

export type WorkerHealth = typeof aiWorkerHeartbeats.$inferSelect;

export interface RecoveredJob {
  id: string;
  agentKey: string | null;
  /** The execution the dead attempt left open, if it had started one. */
  executionId: string | null;
  /** True when attempts were used up and the job is now failed for good. */
  failed: boolean;
}

export class AgentJobService {
  // ---- settings ----------------------------------------------------------

  async getSettings(): Promise<RuntimeSettings> {
    const [row] = await db().select().from(aiRuntimeSettings).limit(1);
    if (row) return row;
    // The migration inserts it; this covers a database restored without it.
    await db()
      .insert(aiRuntimeSettings)
      .values({ id: 1 })
      .onConflictDoNothing();
    const [again] = await db().select().from(aiRuntimeSettings).limit(1);
    return again;
  }

  async setPaused(
    actor: Actor,
    paused: boolean,
    reason?: string | null,
  ): Promise<RuntimeSettings> {
    requireRuntimeControl(actor);
    await this.getSettings();
    const [row] = await db()
      .update(aiRuntimeSettings)
      .set(
        paused
          ? {
              paused: true,
              pausedAt: sql`now()`,
              pausedByUserId: actor.kind === "user" ? actor.userId : null,
              pauseReason: redactSummary(reason, 300) ?? null,
              updatedAt: sql`now()`,
            }
          : {
              paused: false,
              pausedAt: null,
              pausedByUserId: null,
              pauseReason: null,
              updatedAt: sql`now()`,
            },
      )
      .where(eq(aiRuntimeSettings.id, 1))
      .returning();
    return row;
  }

  async setLimits(actor: Actor, params: unknown): Promise<RuntimeSettings> {
    requireRuntimeControl(actor);
    const input = parseOrFail(
      z
        .object({
          maxConcurrentJobs: z.number().int().min(1).max(10),
          maxConcurrentPerAgent: z.number().int().min(1).max(5),
        })
        .strict(),
      params,
      "Concurrency must be 1 to 10 overall and 1 to 5 per agent.",
    );
    await this.getSettings();
    const [row] = await db()
      .update(aiRuntimeSettings)
      .set({ ...input, updatedAt: sql`now()` })
      .where(eq(aiRuntimeSettings.id, 1))
      .returning();
    return row;
  }

  // ---- enqueue -----------------------------------------------------------

  /**
   * Add a job. Returns the existing active job instead of a second one when
   * `dedupeKey` matches a queued or running job.
   */
  async enqueue(
    actor: Actor,
    params: unknown,
  ): Promise<{ id: string; created: boolean }> {
    requireRuntimeControl(actor);
    const input = parseOrFail(enqueueSchema, params, "Invalid job.");
    if (
      Buffer.byteLength(JSON.stringify(input.payload)) > JOB_LIMITS.payloadBytes
    ) {
      parseOrFail(
        z.never(),
        null,
        `A job payload may be at most ${JOB_LIMITS.payloadBytes} bytes.`,
      );
    }
    const [row] = await db()
      .insert(aiAgentJobs)
      .values({
        agentKey: input.agentKey ?? null,
        kind: input.kind,
        payload: input.payload,
        priority: input.priority,
        runAt: input.runAt ?? sql`now()`,
        maxAttempts: input.maxAttempts,
        timeoutSeconds: input.timeoutSeconds,
        dedupeKey: input.dedupeKey ?? null,
        createdByUserId: actor.kind === "user" ? actor.userId : null,
      })
      .onConflictDoNothing()
      .returning({ id: aiAgentJobs.id });
    if (row) return { id: row.id, created: true };

    // A duplicate: the active job with this key.
    const [existing] = input.dedupeKey
      ? await db()
          .select({ id: aiAgentJobs.id })
          .from(aiAgentJobs)
          .where(
            and(
              eq(aiAgentJobs.dedupeKey, input.dedupeKey),
              inArray(aiAgentJobs.status, ["queued", "running"]),
            ),
          )
          .limit(1)
      : [];
    if (!existing) throw conflict("The job could not be added.");
    return { id: existing.id, created: false };
  }

  // ---- claim / finish ----------------------------------------------------

  /**
   * Take the next runnable job, or none. Nothing starts while the platform is
   * paused, while the concurrency caps are full, or for an agent that is
   * paused, being paused, or disabled: such a job simply waits.
   */
  async claimNext(
    actor: Actor,
    worker: string,
    explicitNow?: Date,
  ): Promise<JobRow | null> {
    requireSystem(actor);
    const now = explicitNow ?? new Date();
    // `run_at` is stamped by the database's clock to the microsecond. A Node
    // `Date` is truncated to the millisecond and can read earlier than a job
    // stored a moment before, which would hide it from the very next claim.
    // Unless a caller names the time, ask the database.
    const dueAt = explicitNow
      ? lte(aiAgentJobs.runAt, now)
      : lte(aiAgentJobs.runAt, sql`now()`);
    return db().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${CLAIM_LOCK_KEY})`);

      const [settings] = await tx.select().from(aiRuntimeSettings).limit(1);
      if (settings?.paused) return null;
      const maxConcurrent = settings?.maxConcurrentJobs ?? 2;
      const maxPerAgent = settings?.maxConcurrentPerAgent ?? 1;

      // Only a live lease holds a slot.
      const running = await tx
        .select({ agentKey: aiAgentJobs.agentKey, n: count() })
        .from(aiAgentJobs)
        .where(
          and(
            eq(aiAgentJobs.status, "running"),
            gt(aiAgentJobs.lockedUntil, now),
          ),
        )
        .groupBy(aiAgentJobs.agentKey);
      const runningTotal = running.reduce((sum, r) => sum + r.n, 0);
      const runningFor = (key: string | null) =>
        key === null ? 0 : (running.find((r) => r.agentKey === key)?.n ?? 0);

      const candidates = await tx
        .select({ job: aiAgentJobs })
        .from(aiAgentJobs)
        .leftJoin(aiAgents, eq(aiAgents.key, aiAgentJobs.agentKey))
        .where(
          and(
            eq(aiAgentJobs.status, "queued"),
            dueAt,
            // A job for an agent that has stopped taking work waits.
            or(
              isNull(aiAgentJobs.agentKey),
              isNull(aiAgents.id),
              and(
                eq(aiAgents.controlState, "active"),
                sql`${aiAgents.implementationStatus} <> 'disabled'`,
              ),
            ),
          ),
        )
        .orderBy(
          asc(aiAgentJobs.priority),
          asc(aiAgentJobs.runAt),
          asc(aiAgentJobs.createdAt),
        )
        .limit(25)
        .for("update", { of: aiAgentJobs, skipLocked: true });

      for (const { job } of candidates) {
        const slots = startableSlots({
          running: runningTotal,
          runningForAgent: runningFor(job.agentKey),
          maxConcurrent,
          maxConcurrentPerAgent: maxPerAgent,
          agentScoped: job.agentKey !== null,
        });
        if (slots < 1) continue;
        const [claimed] = await tx
          .update(aiAgentJobs)
          .set({
            status: "running",
            attempts: sql`${aiAgentJobs.attempts} + 1`,
            lockedBy: worker,
            lockedUntil: new Date(now.getTime() + job.timeoutSeconds * 1000),
            heartbeatAt: now,
            startedAt: job.startedAt ?? now,
            updatedAt: now,
          })
          .where(
            and(eq(aiAgentJobs.id, job.id), eq(aiAgentJobs.status, "queued")),
          )
          .returning();
        if (claimed) return claimed;
      }
      return null;
    });
  }

  /** Extend the lease while a long job is still working. False: the lease was lost. */
  async heartbeat(
    actor: Actor,
    jobId: string,
    worker: string,
    now: Date = new Date(),
  ): Promise<boolean> {
    requireSystem(actor);
    const job = await this.find(jobId);
    const rows = await db()
      .update(aiAgentJobs)
      .set({
        heartbeatAt: now,
        lockedUntil: new Date(now.getTime() + job.timeoutSeconds * 1000),
        updatedAt: now,
      })
      .where(
        and(
          eq(aiAgentJobs.id, jobId),
          eq(aiAgentJobs.status, "running"),
          eq(aiAgentJobs.lockedBy, worker),
        ),
      )
      .returning({ id: aiAgentJobs.id });
    return rows.length === 1;
  }

  async linkExecution(
    actor: Actor,
    jobId: string,
    executionId: string,
  ): Promise<void> {
    requireSystem(actor);
    await db()
      .update(aiAgentJobs)
      .set({ executionId, updatedAt: sql`now()` })
      .where(eq(aiAgentJobs.id, jobId));
  }

  /** Succeed. False when the lease was lost (another worker owns the job now). */
  async complete(
    actor: Actor,
    jobId: string,
    worker: string,
    summary: string | null,
    now: Date = new Date(),
  ): Promise<boolean> {
    requireSystem(actor);
    const rows = await db()
      .update(aiAgentJobs)
      .set({
        status: "succeeded",
        resultSummary: redactSummary(summary, JOB_LIMITS.summary) ?? null,
        lastError: null,
        lockedBy: null,
        lockedUntil: null,
        finishedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(aiAgentJobs.id, jobId),
          eq(aiAgentJobs.status, "running"),
          eq(aiAgentJobs.lockedBy, worker),
        ),
      )
      .returning({ id: aiAgentJobs.id });
    return rows.length === 1;
  }

  /**
   * Record a failed attempt. Retryable and attempts left: back to `queued`
   * after a delay. Otherwise `failed`, for good. Returns what happened.
   */
  async fail(
    actor: Actor,
    jobId: string,
    worker: string,
    error: string,
    options: { retryable: boolean } = { retryable: true },
    now: Date = new Date(),
  ): Promise<"retry" | "failed" | "lost"> {
    requireSystem(actor);
    const message = redactSummary(error, JOB_LIMITS.error) ?? "The job failed.";
    const job = await this.find(jobId);
    if (job.status !== "running" || job.lockedBy !== worker) return "lost";
    const again = options.retryable && canRetry(job.attempts, job.maxAttempts);
    const rows = await db()
      .update(aiAgentJobs)
      .set(
        again
          ? {
              status: "queued",
              runAt: nextRetryAt(now, job.attempts),
              lastError: message,
              lockedBy: null,
              lockedUntil: null,
              updatedAt: now,
            }
          : {
              status: "failed",
              lastError: message,
              lockedBy: null,
              lockedUntil: null,
              finishedAt: now,
              updatedAt: now,
            },
      )
      .where(
        and(
          eq(aiAgentJobs.id, jobId),
          eq(aiAgentJobs.status, "running"),
          eq(aiAgentJobs.lockedBy, worker),
        ),
      )
      .returning({ id: aiAgentJobs.id });
    if (rows.length !== 1) return "lost";
    return again ? "retry" : "failed";
  }

  /**
   * Find jobs whose worker stopped (lease expired) and give each its outcome:
   * back in the queue with a delay, or failed when attempts are used up.
   */
  async recoverExpired(
    actor: Actor,
    now: Date = new Date(),
  ): Promise<RecoveredJob[]> {
    requireSystem(actor);
    const expired = await db()
      .select()
      .from(aiAgentJobs)
      .where(
        and(
          eq(aiAgentJobs.status, "running"),
          lt(aiAgentJobs.lockedUntil, now),
        ),
      );
    const recovered: RecoveredJob[] = [];
    for (const job of expired) {
      const again = canRetry(job.attempts, job.maxAttempts);
      const message = "The worker stopped before finishing (lease expired).";
      const rows = await db()
        .update(aiAgentJobs)
        .set(
          again
            ? {
                status: "queued",
                runAt: nextRetryAt(now, job.attempts),
                lastError: message,
                lockedBy: null,
                lockedUntil: null,
                updatedAt: now,
              }
            : {
                status: "failed",
                lastError: message,
                lockedBy: null,
                lockedUntil: null,
                finishedAt: now,
                updatedAt: now,
              },
        )
        .where(
          and(
            eq(aiAgentJobs.id, job.id),
            eq(aiAgentJobs.status, "running"),
            lt(aiAgentJobs.lockedUntil, now),
          ),
        )
        .returning({ id: aiAgentJobs.id });
      if (rows.length === 1) {
        recovered.push({
          id: job.id,
          agentKey: job.agentKey,
          executionId: job.executionId,
          failed: !again,
        });
      }
    }
    return recovered;
  }

  async isCancelRequested(jobId: string): Promise<boolean> {
    const job = await this.find(jobId);
    return job.cancelRequestedAt !== null || job.status === "cancelled";
  }

  /** Mark a running job cancelled once its handler has stopped. */
  async acknowledgeCancel(
    actor: Actor,
    jobId: string,
    worker: string,
    now: Date = new Date(),
  ): Promise<boolean> {
    requireSystem(actor);
    const rows = await db()
      .update(aiAgentJobs)
      .set({
        status: "cancelled",
        lockedBy: null,
        lockedUntil: null,
        finishedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(aiAgentJobs.id, jobId),
          eq(aiAgentJobs.status, "running"),
          eq(aiAgentJobs.lockedBy, worker),
        ),
      )
      .returning({ id: aiAgentJobs.id });
    return rows.length === 1;
  }

  // ---- administrator controls -------------------------------------------

  /** A queued job is cancelled at once; a running one is asked to stop. */
  async cancel(actor: Actor, jobId: string): Promise<JobRow> {
    requireRuntimeControl(actor);
    assertUuid(jobId, "Job");
    const queued = await db()
      .update(aiAgentJobs)
      .set({
        status: "cancelled",
        cancelRequestedAt: sql`now()`,
        finishedAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(aiAgentJobs.id, jobId), eq(aiAgentJobs.status, "queued")))
      .returning();
    if (queued[0]) return queued[0];

    const running = await db()
      .update(aiAgentJobs)
      .set({ cancelRequestedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(aiAgentJobs.id, jobId), eq(aiAgentJobs.status, "running")))
      .returning();
    if (running[0]) return running[0];

    const job = await this.find(jobId);
    throw conflict("A finished job cannot be cancelled.", {
      status: job.status,
    });
  }

  /** Put a failed or cancelled job back in the queue with its attempts reset. */
  async retry(actor: Actor, jobId: string): Promise<JobRow> {
    requireRuntimeControl(actor);
    assertUuid(jobId, "Job");
    let rows: JobRow[];
    try {
      rows = await db()
        .update(aiAgentJobs)
        .set({
          status: "queued",
          attempts: 0,
          runAt: sql`now()`,
          lastError: null,
          cancelRequestedAt: null,
          finishedAt: null,
          executionId: null,
          updatedAt: sql`now()`,
        })
        .where(
          and(
            eq(aiAgentJobs.id, jobId),
            inArray(aiAgentJobs.status, ["failed", "cancelled"]),
          ),
        )
        .returning();
    } catch (error) {
      // A schedule may already have queued a fresh job with the same key; only
      // one active job per key is allowed (ai_agent_jobs_dedupe_active_uidx).
      if (isUniqueViolation(error)) {
        throw conflict(
          "An active job with the same key already exists, so this one was not retried.",
        );
      }
      throw error;
    }
    if (rows[0]) return rows[0];
    await this.find(jobId);
    throw conflict("Only a failed or cancelled job can be retried.");
  }

  // ---- reads -------------------------------------------------------------

  private async find(jobId: string): Promise<JobRow> {
    const [row] = await db()
      .select()
      .from(aiAgentJobs)
      .where(eq(aiAgentJobs.id, jobId))
      .limit(1);
    if (!row) throw notFound("Job not found.");
    return row;
  }

  async get(actor: Actor, jobId: string): Promise<JobRow> {
    requireRuntimeControl(actor);
    assertUuid(jobId, "Job");
    return this.find(jobId);
  }

  async list(actor: Actor, filters: JobFilters = {}): Promise<JobRow[]> {
    requireRuntimeControl(actor);
    const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
    return db()
      .select()
      .from(aiAgentJobs)
      .where(
        and(
          filters.status ? eq(aiAgentJobs.status, filters.status) : undefined,
          filters.agentKey
            ? eq(aiAgentJobs.agentKey, filters.agentKey)
            : undefined,
        ),
      )
      .orderBy(desc(aiAgentJobs.createdAt))
      .limit(limit);
  }

  async summary(actor: Actor, now: Date = new Date()): Promise<JobSummary> {
    requireRuntimeControl(actor);
    const rows = await db()
      .select({ status: aiAgentJobs.status, n: count() })
      .from(aiAgentJobs)
      .groupBy(aiAgentJobs.status);
    const counts: Record<JobStatus, number> = {
      queued: 0,
      running: 0,
      succeeded: 0,
      failed: 0,
      cancelled: 0,
    };
    for (const row of rows) counts[row.status as JobStatus] = row.n;

    const [oldest] = await db()
      .select({ at: sql<string | null>`min(${aiAgentJobs.runAt})` })
      .from(aiAgentJobs)
      .where(
        and(eq(aiAgentJobs.status, "queued"), lte(aiAgentJobs.runAt, now)),
      );
    const [expired] = await db()
      .select({ n: count() })
      .from(aiAgentJobs)
      .where(
        and(
          eq(aiAgentJobs.status, "running"),
          lt(aiAgentJobs.lockedUntil, now),
        ),
      );
    return {
      counts,
      oldestDueAgeSeconds: oldest?.at
        ? Math.max(
            0,
            Math.floor((now.getTime() - new Date(oldest.at).getTime()) / 1000),
          )
        : null,
      expiredLeases: expired?.n ?? 0,
    };
  }

  // ---- schedules ---------------------------------------------------------

  /**
   * Make sure a schedule exists. Creates it, or refreshes what the CODE owns
   * (what it runs and why); never overwrites what an administrator may have
   * changed (interval, enabled) or when it next runs.
   */
  async ensureSchedule(actor: Actor, params: unknown): Promise<void> {
    requireSystem(actor);
    const input = parseOrFail(scheduleSchema, params, "Invalid schedule.");
    await db()
      .insert(aiAgentSchedules)
      .values({
        key: input.key,
        agentKey: input.agentKey ?? null,
        kind: input.kind,
        description: input.description,
        payload: input.payload,
        intervalSeconds: input.intervalSeconds,
        timeoutSeconds: input.timeoutSeconds,
        maxAttempts: input.maxAttempts,
      })
      .onConflictDoUpdate({
        target: aiAgentSchedules.key,
        set: {
          agentKey: input.agentKey ?? null,
          kind: input.kind,
          description: input.description,
          payload: input.payload,
          timeoutSeconds: input.timeoutSeconds,
          maxAttempts: input.maxAttempts,
        },
      });
  }

  async listSchedules(actor: Actor): Promise<ScheduleRow[]> {
    requireRuntimeControl(actor);
    return db()
      .select()
      .from(aiAgentSchedules)
      .orderBy(asc(aiAgentSchedules.key));
  }

  async setScheduleEnabled(
    actor: Actor,
    key: string,
    enabled: boolean,
  ): Promise<ScheduleRow> {
    requireRuntimeControl(actor);
    const rows = await db()
      .update(aiAgentSchedules)
      .set({
        enabled,
        // Turning a schedule back on must not fire every slot it missed.
        ...(enabled ? { nextRunAt: sql`now()` } : {}),
        updatedAt: sql`now()`,
      })
      .where(eq(aiAgentSchedules.key, key))
      .returning();
    if (!rows[0]) throw notFound("Schedule not found.");
    return rows[0];
  }

  /**
   * Queue one run of a schedule now, as an administrator asked. It uses the
   * schedule's own job definition and the same dedupe rule as its automatic
   * runs, so pressing it twice, or while a run is active, queues nothing new.
   */
  async runScheduleNow(
    actor: Actor,
    key: string,
  ): Promise<{ id: string; created: boolean }> {
    requireRuntimeControl(actor);
    const [schedule] = await db()
      .select()
      .from(aiAgentSchedules)
      .where(eq(aiAgentSchedules.key, key))
      .limit(1);
    if (!schedule) throw notFound("Schedule not found.");
    return this.enqueue(actor, {
      agentKey: schedule.agentKey,
      kind: schedule.kind,
      payload: schedule.payload,
      maxAttempts: schedule.maxAttempts,
      timeoutSeconds: schedule.timeoutSeconds,
      dedupeKey: `schedule:${schedule.key}`,
    });
  }

  /**
   * Turn every due schedule into a job. Safe to call from several workers at
   * once: a due schedule is locked `SKIP LOCKED`, its slot is unique, and a
   * schedule whose previous job is still active is not queued again.
   */
  async enqueueDueSchedules(
    actor: Actor,
    now: Date = new Date(),
  ): Promise<number> {
    requireSystem(actor);
    return db().transaction(async (tx) => {
      const due = await tx
        .select()
        .from(aiAgentSchedules)
        .where(
          and(
            eq(aiAgentSchedules.enabled, true),
            lte(aiAgentSchedules.nextRunAt, now),
          ),
        )
        .for("update", { skipLocked: true });

      let added = 0;
      for (const schedule of due) {
        const slot = scheduleSlot(schedule.key, schedule.nextRunAt);
        const inserted = await tx
          .insert(aiAgentJobs)
          .values({
            agentKey: schedule.agentKey,
            kind: schedule.kind,
            payload: schedule.payload,
            maxAttempts: schedule.maxAttempts,
            timeoutSeconds: schedule.timeoutSeconds,
            dedupeKey: `schedule:${schedule.key}`,
            scheduleSlot: slot,
            runAt: now,
          })
          .onConflictDoNothing()
          .returning({ id: aiAgentJobs.id });
        if (inserted.length === 1) added += 1;
        await tx
          .update(aiAgentSchedules)
          .set({
            nextRunAt: nextScheduleRun(
              schedule.nextRunAt,
              schedule.intervalSeconds,
              now,
            ),
            lastEnqueuedAt:
              inserted.length === 1 ? now : schedule.lastEnqueuedAt,
            updatedAt: now,
          })
          .where(eq(aiAgentSchedules.key, schedule.key));
      }
      return added;
    });
  }

  // ---- worker health -----------------------------------------------------

  async recordHeartbeat(
    actor: Actor,
    worker: string,
    stats: {
      at: Date;
      tickMs: number;
      jobsRun: number;
      jobsFailed: number;
      recovered: number;
      error: string | null;
    },
  ): Promise<void> {
    requireSystem(actor);
    const error = redactSummary(stats.error, 500) ?? null;
    await db()
      .insert(aiWorkerHeartbeats)
      .values({
        worker,
        lastTickAt: stats.at,
        lastTickMs: stats.tickMs,
        lastJobsRun: stats.jobsRun,
        lastJobsFailed: stats.jobsFailed,
        lastRecovered: stats.recovered,
        lastError: error,
        ticks: 1,
      })
      .onConflictDoUpdate({
        target: aiWorkerHeartbeats.worker,
        set: {
          lastTickAt: stats.at,
          lastTickMs: stats.tickMs,
          lastJobsRun: stats.jobsRun,
          lastJobsFailed: stats.jobsFailed,
          lastRecovered: stats.recovered,
          lastError: error,
          ticks: sql`${aiWorkerHeartbeats.ticks} + 1`,
        },
      });
  }

  async workerHealth(actor: Actor): Promise<WorkerHealth[]> {
    requireRuntimeControl(actor);
    return db()
      .select()
      .from(aiWorkerHeartbeats)
      .orderBy(desc(aiWorkerHeartbeats.lastTickAt));
  }
}
