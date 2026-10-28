import { eq, inArray, like } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { systemActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  aiAgentExecutions,
  aiAgentFindings,
  aiAgentJobs,
  aiAgentSchedules,
  aiAgents,
  aiRuntimeSettings,
  aiWorkerHeartbeats,
  projectBlockers,
} from "@/server/db/schema";
import { DEFAULT_SCHEDULES } from "@/server/jobs/registry";
import { PermanentJobError, type JobHandler } from "@/server/jobs/types";
import { AgentFindingService } from "@/server/services/agent-finding.service";
import { AgentJobService } from "@/server/services/agent-jobs.service";
import { AgentRuntimeOverviewService } from "@/server/services/agent-runtime-overview.service";
import { AgentWorkerService } from "@/server/services/agent-worker.service";
import { ProjectBlockerService } from "@/server/services/project-blocker.service";

import {
  anonymous,
  createAdmin,
  createTestAgent,
  expectAppError as expectAppErrorWith,
  expectDbRefusal as expectDbRefusalWith,
  purgeTestData,
  userActor,
  type TestAgent,
} from "./ai-agents-kit";

/**
 * The agent runtime against a real Postgres (D-0046): the queue, leases,
 * retries, schedules, the worker's recording, findings and the blocker
 * register. Every job here is made by the test and removed by it; the tables
 * are otherwise untouched by other suites.
 */

/** The kit takes a thunk; these take the promise so call sites read plainly. */
const expectAppError = (
  work: PromiseLike<unknown>,
  code: Parameters<typeof expectAppErrorWith>[1],
) => expectAppErrorWith(async () => work, code);
const expectDbRefusal = (work: PromiseLike<unknown>, needle: string) =>
  expectDbRefusalWith(async () => work, needle);

const jobs = new AgentJobService();
const findings = new AgentFindingService();
const blockers = new ProjectBlockerService();
const system = systemActor("runtime-integration-test");
const minutes = (n: number) => n * 60 * 1000;

let admin: Awaited<ReturnType<typeof createAdmin>>;
let agent: TestAgent;

async function resetRuntime() {
  await db().delete(aiAgentJobs).where(like(aiAgentJobs.kind, "it.%"));
  await db().delete(aiAgentSchedules).where(like(aiAgentSchedules.key, "it.%"));
  await db().delete(aiAgentFindings).where(like(aiAgentFindings.kind, "it-%"));
  await db()
    .update(aiRuntimeSettings)
    .set({
      paused: false,
      pausedAt: null,
      pausedByUserId: null,
      pauseReason: null,
      maxConcurrentJobs: 2,
      maxConcurrentPerAgent: 1,
    })
    .where(eq(aiRuntimeSettings.id, 1));
}

beforeAll(async () => {
  admin = await createAdmin();
  agent = await createTestAgent();
  await jobs.getSettings();
});

beforeEach(resetRuntime);

afterAll(async () => {
  await resetRuntime();
  await db()
    .delete(aiWorkerHeartbeats)
    .where(like(aiWorkerHeartbeats.worker, "it-%"));
  await db().delete(projectBlockers).where(like(projectBlockers.title, "IT %"));
  await purgeTestData();
});

const enqueue = (overrides: Record<string, unknown> = {}) =>
  jobs.enqueue(system, { kind: "it.job", ...overrides });

describe("enqueue", () => {
  it("stores a job and refuses invalid ones", async () => {
    const { id, created } = await enqueue({ agentKey: agent.key });
    expect(created).toBe(true);
    const job = await jobs.get(system, id);
    expect(job.status).toBe("queued");
    expect(job.attempts).toBe(0);

    await expectAppError(enqueue({ kind: "Bad Kind!" }), "validation_failed");
    await expectAppError(enqueue({ maxAttempts: 99 }), "validation_failed");
    await expectAppError(enqueue({ timeoutSeconds: 1 }), "validation_failed");
    await expectAppError(
      enqueue({ payload: { blob: "x".repeat(9000) } }),
      "validation_failed",
    );
    await expectAppError(enqueue({ unknown: true }), "validation_failed");
  });

  it("a duplicate key returns the active job, and a finished one frees the key", async () => {
    const first = await enqueue({ dedupeKey: "it:dup" });
    const second = await enqueue({ dedupeKey: "it:dup" });
    expect(second).toEqual({ id: first.id, created: false });

    const claimed = await jobs.claimNext(system, "it-w");
    await jobs.complete(system, claimed!.id, "it-w", "done");
    const third = await enqueue({ dedupeKey: "it:dup" });
    expect(third.created).toBe(true);
    expect(third.id).not.toBe(first.id);
  });

  it("only an administrator or the system may enqueue", async () => {
    await expectAppError(
      jobs.enqueue(anonymous, { kind: "it.job" }),
      "unauthenticated",
    );
    await expectAppError(
      jobs.enqueue(userActor("student"), { kind: "it.job" }),
      "forbidden",
    );
    const ok = await jobs.enqueue(admin.actor, { kind: "it.job" });
    expect(ok.created).toBe(true);
  });
});

describe("claiming", () => {
  it("runs by priority, then age, and not before run_at", async () => {
    const due = new Date(Date.now() - minutes(1));
    const later = await enqueue({ priority: 100, runAt: due });
    const urgent = await enqueue({ priority: 1, runAt: due });
    const now = new Date();
    const future = await enqueue({
      priority: 0,
      runAt: new Date(now.getTime() + minutes(10)),
    });

    const a = await jobs.claimNext(system, "it-w", now);
    expect(a?.id).toBe(urgent.id);
    await jobs.complete(system, a!.id, "it-w", null);
    const b = await jobs.claimNext(system, "it-w", now);
    expect(b?.id).toBe(later.id);
    await jobs.complete(system, b!.id, "it-w", null);
    expect(await jobs.claimNext(system, "it-w", now)).toBeNull();

    const c = await jobs.claimNext(
      system,
      "it-w",
      new Date(now.getTime() + minutes(11)),
    );
    expect(c?.id).toBe(future.id);
  });

  it("two workers claiming at once never get the same job", async () => {
    await enqueue();
    await jobs.setLimits(admin.actor, {
      maxConcurrentJobs: 5,
      maxConcurrentPerAgent: 5,
    });
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => jobs.claimNext(system, `it-w${i}`)),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("many jobs and many workers: every job is claimed exactly once", async () => {
    await jobs.setLimits(admin.actor, {
      maxConcurrentJobs: 10,
      maxConcurrentPerAgent: 5,
    });
    for (let i = 0; i < 8; i += 1) await enqueue();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => jobs.claimNext(system, `it-w${i}`)),
    );
    const ids = results.filter(Boolean).map((j) => j!.id);
    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
  });

  it("only the system may claim", async () => {
    await enqueue();
    await expectAppError(jobs.claimNext(admin.actor, "x"), "forbidden");
    await expectAppError(jobs.claimNext(anonymous, "x"), "unauthenticated");
  });
});

describe("limits and controls", () => {
  it("the global cap holds, and a finished job frees its slot", async () => {
    await jobs.setLimits(admin.actor, {
      maxConcurrentJobs: 1,
      maxConcurrentPerAgent: 1,
    });
    await enqueue();
    await enqueue();
    const first = await jobs.claimNext(system, "it-w");
    expect(first).not.toBeNull();
    expect(await jobs.claimNext(system, "it-w2")).toBeNull();
    await jobs.complete(system, first!.id, "it-w", null);
    expect(await jobs.claimNext(system, "it-w2")).not.toBeNull();
  });

  it("the per-agent cap holds, and system jobs have none", async () => {
    await jobs.setLimits(admin.actor, {
      maxConcurrentJobs: 4,
      maxConcurrentPerAgent: 1,
    });
    await enqueue({ agentKey: agent.key });
    await enqueue({ agentKey: agent.key });
    await enqueue();
    await enqueue();
    const claimed = [
      await jobs.claimNext(system, "a"),
      await jobs.claimNext(system, "b"),
      await jobs.claimNext(system, "c"),
      await jobs.claimNext(system, "d"),
    ];
    const forAgent = claimed.filter((j) => j?.agentKey === agent.key);
    const forSystem = claimed.filter((j) => j && j.agentKey === null);
    expect(forAgent).toHaveLength(1);
    expect(forSystem).toHaveLength(2);
  });

  it("a global pause starts nothing and a resume starts again", async () => {
    await enqueue();
    await jobs.setPaused(admin.actor, true, "maintenance");
    expect((await jobs.getSettings()).paused).toBe(true);
    expect(await jobs.claimNext(system, "it-w")).toBeNull();
    await jobs.setPaused(admin.actor, false);
    expect(await jobs.claimNext(system, "it-w")).not.toBeNull();
  });

  it("a paused agent's jobs wait; other jobs still run", async () => {
    const waiting = await enqueue({ agentKey: agent.key });
    const other = await enqueue();
    await db()
      .update(aiAgents)
      .set({ controlState: "paused", pausedAt: new Date() })
      .where(eq(aiAgents.key, agent.key));
    try {
      const claimed = await jobs.claimNext(system, "it-w");
      expect(claimed?.id).toBe(other.id);
      expect(await jobs.claimNext(system, "it-w2")).toBeNull();
      expect((await jobs.get(system, waiting.id)).status).toBe("queued");
    } finally {
      await db()
        .update(aiAgents)
        .set({ controlState: "active", pausedAt: null })
        .where(eq(aiAgents.key, agent.key));
    }
    expect(await jobs.claimNext(system, "it-w3")).not.toBeNull();
  });

  it("only an administrator may pause or change limits", async () => {
    await expectAppError(
      jobs.setPaused(userActor("student"), true),
      "forbidden",
    );
    await expectAppError(
      jobs.setLimits(userActor("parent"), {
        maxConcurrentJobs: 3,
        maxConcurrentPerAgent: 1,
      }),
      "forbidden",
    );
    await expectAppError(
      jobs.setLimits(admin.actor, {
        maxConcurrentJobs: 99,
        maxConcurrentPerAgent: 1,
      }),
      "validation_failed",
    );
  });
});

describe("retry, recovery and cancellation", () => {
  it("a retryable failure is queued again after a delay, until attempts run out", async () => {
    const { id } = await enqueue({ maxAttempts: 3 });
    // A job's run_at is the database's clock to the microsecond; a Node Date
    // taken right after can read earlier. Name a time clearly after it.
    const t0 = new Date(Date.now() + 1000);

    let job = await jobs.claimNext(system, "it-w", t0);
    expect(job?.attempts).toBe(1);
    expect(await jobs.fail(system, id, "it-w", "boom", undefined, t0)).toBe(
      "retry",
    );
    job = await jobs.get(system, id);
    expect(job.status).toBe("queued");
    expect(job.runAt.getTime()).toBeGreaterThan(t0.getTime());
    // Not yet due.
    expect(await jobs.claimNext(system, "it-w", t0)).toBeNull();

    const t1 = new Date(t0.getTime() + minutes(1));
    await jobs.claimNext(system, "it-w", t1);
    expect(await jobs.fail(system, id, "it-w", "boom", undefined, t1)).toBe(
      "retry",
    );
    const t2 = new Date(t1.getTime() + minutes(5));
    await jobs.claimNext(system, "it-w", t2);
    expect(await jobs.fail(system, id, "it-w", "boom", undefined, t2)).toBe(
      "failed",
    );
    const done = await jobs.get(system, id);
    expect(done.status).toBe("failed");
    expect(done.attempts).toBe(3);
    expect(done.lastError).toContain("boom");
    expect(done.finishedAt).not.toBeNull();
  });

  it("a permanent failure is not retried", async () => {
    const { id } = await enqueue({ maxAttempts: 5 });
    await jobs.claimNext(system, "it-w");
    expect(
      await jobs.fail(system, id, "it-w", "bad input", { retryable: false }),
    ).toBe("failed");
  });

  it("retrying a failed job whose key was queued again is a conflict, not a database error", async () => {
    const { id } = await enqueue({ dedupeKey: "it:retry-dup", maxAttempts: 1 });
    await jobs.claimNext(system, "it-w");
    expect(await jobs.fail(system, id, "it-w", "boom")).toBe("failed");
    // A schedule (or anyone) queues a fresh job with the same key.
    const fresh = await enqueue({ dedupeKey: "it:retry-dup" });
    expect(fresh.id).not.toBe(id);

    await expectAppError(jobs.retry(admin.actor, id), "conflict");
    expect((await jobs.get(system, id)).status).toBe("failed");
  });

  it("a job whose worker died is requeued, and fails when attempts are spent", async () => {
    const longAgo = new Date(Date.now() - minutes(10));
    const { id } = await enqueue({
      maxAttempts: 2,
      timeoutSeconds: 5,
      runAt: new Date(longAgo.getTime() - 1000),
    });
    await jobs.claimNext(system, "dead-worker", longAgo);
    expect((await jobs.get(system, id)).status).toBe("running");

    // The lease ended minutes ago: it is recovered, not left running.
    const recovered = await jobs.recoverExpired(system, new Date());
    expect(recovered.map((r) => r.id)).toContain(id);
    let job = await jobs.get(system, id);
    expect(job.status).toBe("queued");
    expect(job.lastError).toMatch(/lease expired/);

    // Second death uses the last attempt.
    const later = new Date(Date.now() + minutes(5));
    await jobs.claimNext(system, "dead-worker-2", later);
    const again = await jobs.recoverExpired(
      system,
      new Date(later.getTime() + minutes(5)),
    );
    expect(again.find((r) => r.id === id)?.failed).toBe(true);
    job = await jobs.get(system, id);
    expect(job.status).toBe("failed");
  });

  it("a live lease is not recovered, and a heartbeat extends it", async () => {
    const { id } = await enqueue({ timeoutSeconds: 60 });
    const now = new Date(Date.now() + 1000);
    await jobs.claimNext(system, "it-w", now);
    expect(await jobs.recoverExpired(system, now)).toHaveLength(0);
    expect(await jobs.heartbeat(system, id, "it-w", now)).toBe(true);
    expect(await jobs.heartbeat(system, id, "someone-else", now)).toBe(false);
  });

  it("a worker that lost its lease cannot finish the job", async () => {
    const { id } = await enqueue();
    await jobs.claimNext(system, "owner");
    expect(await jobs.complete(system, id, "thief", "x")).toBe(false);
    expect(await jobs.fail(system, id, "thief", "x", { retryable: true })).toBe(
      "lost",
    );
    expect(await jobs.complete(system, id, "owner", "ok")).toBe(true);
  });

  it("a queued job cancels at once; a running one is asked to stop; a finished one is refused", async () => {
    const queued = await enqueue();
    expect((await jobs.cancel(admin.actor, queued.id)).status).toBe(
      "cancelled",
    );

    const running = await enqueue();
    await jobs.claimNext(system, "it-w");
    const asked = await jobs.cancel(admin.actor, running.id);
    expect(asked.status).toBe("running");
    expect(asked.cancelRequestedAt).not.toBeNull();
    expect(await jobs.isCancelRequested(running.id)).toBe(true);
    expect(await jobs.acknowledgeCancel(system, running.id, "it-w")).toBe(true);

    await expectAppError(jobs.cancel(admin.actor, running.id), "conflict");
    await expectAppError(
      jobs.cancel(userActor("student"), running.id),
      "forbidden",
    );
  });

  it("an administrator can retry a failed job", async () => {
    const { id } = await enqueue({ maxAttempts: 1 });
    await jobs.claimNext(system, "it-w");
    await jobs.fail(system, id, "it-w", "x");
    expect((await jobs.get(system, id)).status).toBe("failed");
    const again = await jobs.retry(admin.actor, id);
    expect(again.status).toBe("queued");
    expect(again.attempts).toBe(0);
    await expectAppError(jobs.retry(admin.actor, id), "conflict");
  });
});

describe("schedules", () => {
  const schedule = (key: string, overrides = {}) => ({
    key,
    kind: "it.job",
    description: "Test schedule",
    intervalSeconds: 3600,
    ...overrides,
  });

  it("a due schedule becomes exactly one job, even when called twice at once", async () => {
    await jobs.ensureSchedule(system, schedule("it.one"));
    const now = new Date(Date.now() + 1000);
    const added = await Promise.all([
      jobs.enqueueDueSchedules(system, now),
      jobs.enqueueDueSchedules(system, now),
      jobs.enqueueDueSchedules(system, now),
    ]);
    expect(added.reduce((a, b) => a + b, 0)).toBe(1);
    const rows = await db()
      .select()
      .from(aiAgentJobs)
      .where(eq(aiAgentJobs.dedupeKey, "schedule:it.one"));
    expect(rows).toHaveLength(1);
    const [row] = await db()
      .select()
      .from(aiAgentSchedules)
      .where(eq(aiAgentSchedules.key, "it.one"));
    expect(row.nextRunAt.getTime()).toBeGreaterThan(now.getTime());
    expect(row.lastEnqueuedAt).not.toBeNull();
  });

  it("a long outage runs the schedule once, not once per missed interval", async () => {
    await jobs.ensureSchedule(system, schedule("it.gap"));
    const afterOutage = new Date(Date.now() + 10 * 3600 * 1000);
    expect(await jobs.enqueueDueSchedules(system, afterOutage)).toBe(1);
    expect(await jobs.enqueueDueSchedules(system, afterOutage)).toBe(0);
  });

  it("a schedule whose last job is still active is not stacked", async () => {
    await jobs.ensureSchedule(system, schedule("it.stack"));
    const t1 = new Date(Date.now() + 1000);
    expect(await jobs.enqueueDueSchedules(system, t1)).toBe(1);
    // The job never ran. The next interval arrives.
    const t2 = new Date(t1.getTime() + 3600 * 1000 + 1000);
    expect(await jobs.enqueueDueSchedules(system, t2)).toBe(0);
    const rows = await db()
      .select()
      .from(aiAgentJobs)
      .where(eq(aiAgentJobs.dedupeKey, "schedule:it.stack"));
    expect(rows).toHaveLength(1);
  });

  it("a disabled schedule does nothing, and re-enabling does not replay the past", async () => {
    await jobs.ensureSchedule(system, schedule("it.off"));
    await jobs.setScheduleEnabled(admin.actor, "it.off", false);
    expect(
      await jobs.enqueueDueSchedules(system, new Date(Date.now() + 99_999_000)),
    ).toBe(0);
    await jobs.setScheduleEnabled(admin.actor, "it.off", true);
    expect(
      await jobs.enqueueDueSchedules(system, new Date(Date.now() + 1000)),
    ).toBe(1);
    await expectAppError(
      jobs.setScheduleEnabled(admin.actor, "it.missing", true),
      "not_found",
    );
    await expectAppError(
      jobs.setScheduleEnabled(userActor("student"), "it.off", false),
      "forbidden",
    );
  });

  it("ensureSchedule refreshes what code owns but keeps an administrator's choices", async () => {
    await jobs.ensureSchedule(system, schedule("it.keep"));
    await jobs.setScheduleEnabled(admin.actor, "it.keep", false);
    await db()
      .update(aiAgentSchedules)
      .set({ intervalSeconds: 7200 })
      .where(eq(aiAgentSchedules.key, "it.keep"));
    await jobs.ensureSchedule(
      system,
      schedule("it.keep", { description: "New words", intervalSeconds: 60 }),
    );
    const [row] = await db()
      .select()
      .from(aiAgentSchedules)
      .where(eq(aiAgentSchedules.key, "it.keep"));
    expect(row.description).toBe("New words");
    expect(row.enabled).toBe(false);
    expect(row.intervalSeconds).toBe(7200);
  });

  it("a schedule cannot be set to run faster than once a minute", async () => {
    await expectAppError(
      jobs.ensureSchedule(system, schedule("it.fast", { intervalSeconds: 5 })),
      "validation_failed",
    );
  });
});

describe("the worker", () => {
  const ok: JobHandler = {
    kind: "it.ok",
    agentKey: null,
    description: "ok",
    run: async () => ({ summary: "all good" }),
  };
  const agentJob: JobHandler = {
    kind: "it.agent",
    agentKey: "__set_in_test__",
    description: "An agent task for the test",
    run: async () => ({ summary: "agent did the work" }),
  };
  const flaky: JobHandler = {
    kind: "it.flaky",
    agentKey: null,
    description: "fails",
    run: async () => {
      throw new Error("temporary trouble");
    },
  };
  const permanent: JobHandler = {
    kind: "it.permanent",
    agentKey: null,
    description: "fails for good",
    run: async () => {
      throw new PermanentJobError("this input can never work");
    },
  };
  const waits: JobHandler = {
    kind: "it.waits",
    agentKey: null,
    description: "waits for a signal",
    run: ({ signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      }),
  };

  const worker = (...handlers: JobHandler[]) =>
    new AgentWorkerService(new Map(handlers.map((h) => [h.kind, h])), jobs);

  it("runs a job, records it, and writes a heartbeat", async () => {
    const { id } = await enqueue({ kind: "it.ok" });
    const result = await worker(ok).tick({
      worker: "it-tick",
      budgetMs: 20000,
    });
    expect(result).toMatchObject({ ran: 1, succeeded: 1, failed: 0 });
    const job = await jobs.get(system, id);
    expect(job.status).toBe("succeeded");
    expect(job.resultSummary).toBe("all good");
    expect(job.executionId).toBeNull();

    const [beat] = await db()
      .select()
      .from(aiWorkerHeartbeats)
      .where(eq(aiWorkerHeartbeats.worker, "it-tick"));
    expect(beat.lastJobsRun).toBe(1);
    expect(beat.ticks).toBeGreaterThanOrEqual(1);
  });

  it("an agent's job is also an execution the Control Room can show", async () => {
    const handler = { ...agentJob, agentKey: agent.key };
    const { id } = await enqueue({ kind: "it.agent", agentKey: agent.key });
    await worker(handler).tick({ worker: "it-tick", budgetMs: 20000 });
    const job = await jobs.get(system, id);
    expect(job.status).toBe("succeeded");
    expect(job.executionId).not.toBeNull();
    const [execution] = await db()
      .select()
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, job.executionId!));
    expect(execution.status).toBe("succeeded");
    expect(execution.taskDescription).toBe("An agent task for the test");
    expect(execution.outputSummary).toBe("agent did the work");
  });

  it("a failing job is retried, then fails for good with its error and an execution", async () => {
    const handler = { ...flaky, agentKey: agent.key };
    const { id } = await enqueue({
      kind: "it.flaky",
      agentKey: agent.key,
      maxAttempts: 1,
    });
    const result = await worker(handler).tick({ budgetMs: 20000 });
    expect(result.failed).toBe(1);
    const job = await jobs.get(system, id);
    expect(job.status).toBe("failed");
    expect(job.lastError).toContain("temporary trouble");
    const [execution] = await db()
      .select()
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, job.executionId!));
    expect(execution.status).toBe("failed");
  });

  it("a retryable failure goes back to the queue, a permanent one does not", async () => {
    const retryable = await enqueue({ kind: "it.flaky", maxAttempts: 3 });
    const never = await enqueue({ kind: "it.permanent", maxAttempts: 3 });
    const result = await worker(flaky, permanent).tick({ budgetMs: 20000 });
    expect(result).toMatchObject({ ran: 2, retried: 1, failed: 1 });
    expect((await jobs.get(system, retryable.id)).status).toBe("queued");
    expect((await jobs.get(system, never.id)).status).toBe("failed");
  });

  it("a job with no handler fails permanently and says so", async () => {
    const { id } = await enqueue({ kind: "it.unknown" });
    await worker(ok).tick({ budgetMs: 20000 });
    const job = await jobs.get(system, id);
    expect(job.status).toBe("failed");
    expect(job.lastError).toMatch(/No handler/);
  });

  it("a job that never finishes is stopped at its timeout", async () => {
    const { id } = await enqueue({
      kind: "it.waits",
      timeoutSeconds: 5,
      maxAttempts: 1,
    });
    await worker(waits).tick({ budgetMs: 30000 });
    const job = await jobs.get(system, id);
    expect(job.status).toBe("failed");
    expect(job.lastError).toMatch(/did not finish within 5 seconds/);
  }, 20000);

  it("an administrator's cancel stops a running job", async () => {
    const { id } = await enqueue({ kind: "it.waits", timeoutSeconds: 60 });
    const ticking = worker(waits).tick({ budgetMs: 30000 });
    // Wait until it is running, then cancel.
    for (let i = 0; i < 50; i += 1) {
      if ((await jobs.get(system, id)).status === "running") break;
      await new Promise((r) => setTimeout(r, 100));
    }
    await jobs.cancel(admin.actor, id);
    const result = await ticking;
    expect(result.cancelled).toBe(1);
    expect((await jobs.get(system, id)).status).toBe("cancelled");
  }, 20000);

  it("a restarted worker finishes what a dead one left, and closes its execution", async () => {
    const handler = { ...agentJob, agentKey: agent.key };
    const longAgo = new Date(Date.now() - minutes(10));
    const { id } = await enqueue({
      kind: "it.agent",
      agentKey: agent.key,
      timeoutSeconds: 5,
      maxAttempts: 3,
      runAt: new Date(longAgo.getTime() - 1000),
    });
    // A worker claims the job, opens an execution, then dies.
    const claimed = await jobs.claimNext(system, "dead-worker", longAgo);
    expect(claimed?.id).toBe(id);
    const { beginTask } = await import("@/server/services/ai-agent-inprocess");
    const begun = await beginTask({
      agentKey: agent.key,
      runtimeLabel: "test",
      description: "orphaned attempt",
      intendedOutcome: "none",
      inputSummary: "none",
      firstStep: "started",
    });
    if (!begun.ok) throw new Error("test agent refused a task");
    await jobs.linkExecution(system, id, begun.executionId);

    // The next tick recovers it (lease long expired) and closes the orphan.
    const first = await worker(handler).tick({ budgetMs: 20000 });
    expect(first.recovered).toBe(1);
    const [orphan] = await db()
      .select()
      .from(aiAgentExecutions)
      .where(eq(aiAgentExecutions.id, begun.executionId));
    expect(orphan.status).toBe("failed");
    expect(orphan.errorSummary).toMatch(/worker stopped/);
    // Back off for 30 s, so it is queued, not yet run.
    expect((await jobs.get(system, id)).status).toBe("queued");

    // After the delay a later tick completes it.
    await db()
      .update(aiAgentJobs)
      .set({ runAt: new Date(Date.now() - 1000) })
      .where(eq(aiAgentJobs.id, id));
    const second = await worker(handler).tick({ budgetMs: 20000 });
    expect(second.succeeded).toBe(1);
    expect((await jobs.get(system, id)).status).toBe("succeeded");
  });

  it("a paused agent's job stays queued through a tick", async () => {
    const handler = { ...agentJob, agentKey: agent.key };
    const { id } = await enqueue({ kind: "it.agent", agentKey: agent.key });
    await db()
      .update(aiAgents)
      .set({ controlState: "paused", pausedAt: new Date() })
      .where(eq(aiAgents.key, agent.key));
    try {
      const result = await worker(handler).tick({ budgetMs: 20000 });
      expect(result.ran).toBe(0);
      expect((await jobs.get(system, id)).status).toBe("queued");
    } finally {
      await db()
        .update(aiAgents)
        .set({ controlState: "active", pausedAt: null })
        .where(eq(aiAgents.key, agent.key));
    }
  });

  it("due schedules are turned into jobs and run in the same tick", async () => {
    await jobs.ensureSchedule(system, {
      key: "it.sched",
      kind: "it.ok",
      description: "scheduled",
      intervalSeconds: 3600,
    });
    const result = await worker(ok).tick({ budgetMs: 20000 });
    expect(result.scheduled).toBeGreaterThanOrEqual(1);
    expect(result.succeeded).toBeGreaterThanOrEqual(1);
    const rows = await db()
      .select()
      .from(aiAgentJobs)
      .where(eq(aiAgentJobs.dedupeKey, "schedule:it.sched"));
    expect(rows[0].status).toBe("succeeded");
  });
});

describe("findings", () => {
  const raise = (overrides = {}) =>
    findings.raise(system, {
      kind: "it-check",
      severity: "medium",
      title: "Something is off",
      detail: "Look at it.",
      dedupeKey: "it:one",
      evidence: { count: 3 },
      ...overrides,
    });

  it("the same problem is one row that is counted", async () => {
    const first = await raise();
    const second = await raise({ evidence: { count: 4 } });
    expect(second.id).toBe(first.id);
    expect(second.occurrences).toBe(2);
    expect(second.evidence).toEqual({ count: 4 });
  });

  it("settling resolves findings that are no longer true, and a return reopens", async () => {
    await raise({ dedupeKey: "it:a" });
    await raise({ dedupeKey: "it:b" });
    expect(await findings.settle(system, "it-check", ["it:a"])).toBe(1);
    const open = await findings.list(system, { status: "open" });
    expect(
      open.filter((f) => f.kind === "it-check").map((f) => f.dedupeKey),
    ).toEqual(["it:a"]);

    const back = await raise({ dedupeKey: "it:b" });
    expect(back.status).toBe("open");
    expect(back.resolvedAt).toBeNull();
  });

  it("a dismissal by a person stands when the problem is seen again", async () => {
    const row = await raise({ dedupeKey: "it:dismissed" });
    await findings.setStatus(admin.actor, row.id, "dismissed");
    const again = await raise({ dedupeKey: "it:dismissed" });
    expect(again.status).toBe("dismissed");
    expect(
      await findings.settle(system, "it-check", []),
    ).toBeGreaterThanOrEqual(0);
  });

  it("evidence is redacted and permissions are enforced", async () => {
    const row = await raise({
      dedupeKey: "it:redact",
      evidence: { note: "contact me at someone@example.com" },
    });
    expect(JSON.stringify(row.evidence)).not.toContain("someone@example.com");
    await expectAppError(
      findings.setStatus(userActor("student"), row.id, "resolved"),
      "forbidden",
    );
    await expectAppError(findings.list(userActor("student")), "forbidden");
    await expectAppError(findings.raise(admin.actor, {}), "forbidden");
  });
});

describe("the blocker register", () => {
  it("seeds the known blockers once and never reopens a resolved one", async () => {
    await blockers.ensureKnown(system);
    const all = await blockers.list(admin.actor);
    expect(all.length).toBeGreaterThanOrEqual(16);
    expect(await blockers.ensureKnown(system)).toBe(0);

    const target = all.find((b) => b.key === "BLK-016")!;
    const done = await blockers.setStatus(admin.actor, target.id, {
      status: "resolved",
      note: "Monitoring chosen.",
    });
    expect(done.resolvedAt).not.toBeNull();
    await blockers.ensureKnown(system);
    expect((await blockers.get(admin.actor, target.id)).status).toBe(
      "resolved",
    );
    // Put it back so other runs see the seeded state.
    await blockers.setStatus(admin.actor, target.id, {
      status: "waiting_for_owner",
    });
  });

  it("is searchable and filterable", async () => {
    await blockers.ensureKnown(system);
    const byText = await blockers.list(admin.actor, { q: "email provider" });
    expect(byText.map((b) => b.key)).toContain("BLK-008");
    const byCategory = await blockers.list(admin.actor, { category: "legal" });
    expect(byCategory.every((b) => b.category === "legal")).toBe(true);
    const wildcard = await blockers.list(admin.actor, { q: "%" });
    expect(wildcard).toHaveLength(0);
  });

  it("every known blocker holds no secret-looking text", async () => {
    const all = await blockers.list(admin.actor);
    for (const b of all) {
      const text = JSON.stringify(b);
      expect(text).not.toMatch(/AQ\.[A-Za-z0-9_-]{20,}/);
      expect(text).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
    }
  });

  it("only an administrator changes it; a new blocker takes the next key", async () => {
    const [any] = await blockers.list(admin.actor, { openOnly: true });
    await expectAppError(
      blockers.setStatus(userActor("student"), any.id, { status: "resolved" }),
      "forbidden",
    );
    await expectAppError(blockers.list(anonymous), "unauthenticated");
    await expectAppError(
      blockers.setStatus(admin.actor, any.id, { status: "nonsense" }),
      "validation_failed",
    );

    const created = await blockers.create(admin.actor, {
      title: "IT blocker",
      category: "decision",
      description: "Made by a test.",
      affected: "Tests",
      missing: "Nothing",
      whyNeeded: "To test numbering",
      canContinue: "Everything",
      ownerAction: "None",
      blocks: ["testing"],
    });
    expect(created.key).toMatch(/^BLK-\d{3,4}$/);
    expect(created.status).toBe("open");
    await db()
      .delete(projectBlockers)
      .where(eq(projectBlockers.id, created.id));
  });

  it("keeps numbering past BLK-999 (text order would repeat 1000)", async () => {
    const base = {
      title: "IT edge",
      category: "decision" as const,
      description: "d",
      affected: "a",
      missing: "m",
      whyNeeded: "w",
      canContinue: "c",
      ownerAction: "o",
    };
    const input = { ...base, blocks: [] as string[] };
    const [seed] = await db()
      .insert(projectBlockers)
      .values({ ...base, key: "BLK-999" })
      .returning({ id: projectBlockers.id });
    const made: string[] = [seed.id];
    try {
      const first = await blockers.create(admin.actor, input);
      made.push(first.id);
      expect(first.key).toBe("BLK-1000");
      const second = await blockers.create(admin.actor, input);
      made.push(second.id);
      expect(second.key).toBe("BLK-1001");
    } finally {
      await db()
        .delete(projectBlockers)
        .where(inArray(projectBlockers.id, made));
    }
  });
});

describe("the database refuses what the services should never send", () => {
  it("a running job must hold a lease, and a finished one must say when", async () => {
    const { id } = await enqueue();
    await expectDbRefusal(
      db()
        .update(aiAgentJobs)
        .set({ status: "running" })
        .where(eq(aiAgentJobs.id, id)),
      "ai_agent_jobs_running_has_lease",
    );
    await expectDbRefusal(
      db()
        .update(aiAgentJobs)
        .set({ status: "failed", finishedAt: new Date() })
        .where(eq(aiAgentJobs.id, id)),
      "ai_agent_jobs_failed_has_error",
    );
  });

  it("limits are enforced below the service", async () => {
    await expectDbRefusal(
      db().insert(aiAgentJobs).values({ kind: "it.job", maxAttempts: 0 }),
      "ai_agent_jobs_limits",
    );
    await expectDbRefusal(
      db().insert(aiAgentJobs).values({ kind: "BAD KIND" }),
      "ai_agent_jobs_kind_format",
    );
    await expectDbRefusal(
      db()
        .update(aiRuntimeSettings)
        .set({ maxConcurrentJobs: 50 })
        .where(eq(aiRuntimeSettings.id, 1)),
      "ai_runtime_settings_caps",
    );
    await expectDbRefusal(
      db().insert(aiRuntimeSettings).values({ id: 2 }),
      "ai_runtime_settings_singleton",
    );
  });

  it("a schedule slot and an active dedupe key are unique", async () => {
    await db()
      .insert(aiAgentJobs)
      .values({ kind: "it.job", scheduleSlot: "it.slot@1" });
    await expectDbRefusal(
      db()
        .insert(aiAgentJobs)
        .values({ kind: "it.job", scheduleSlot: "it.slot@1" }),
      "ai_agent_jobs_schedule_slot_uidx",
    );
    // Finished jobs do not hold the slot's NAME, but the slot is permanent.
    await db()
      .update(aiAgentJobs)
      .set({ status: "cancelled", finishedAt: new Date() })
      .where(eq(aiAgentJobs.scheduleSlot, "it.slot@1"));
    await expectDbRefusal(
      db()
        .insert(aiAgentJobs)
        .values({ kind: "it.job", scheduleSlot: "it.slot@1" }),
      "ai_agent_jobs_schedule_slot_uidx",
    );
  });

  it("a blocker needs a real key, category and status", async () => {
    const base = {
      title: "IT bad",
      category: "decision",
      description: "d",
      affected: "a",
      missing: "m",
      whyNeeded: "w",
      canContinue: "c",
      ownerAction: "o",
    };
    await expectDbRefusal(
      db()
        .insert(projectBlockers)
        .values({ ...base, key: "X-1" }),
      "project_blockers_key_format",
    );
    await expectDbRefusal(
      db()
        .insert(projectBlockers)
        .values({ ...base, key: "BLK-998", category: "nonsense" }),
      "project_blockers_category",
    );
    await expectDbRefusal(
      db()
        .insert(projectBlockers)
        .values({ ...base, key: "BLK-997", status: "resolved" }),
      "project_blockers_resolved_iff",
    );
  });
});

describe("the runtime overview and controls", () => {
  const overview = new AgentRuntimeOverviewService();

  it("reports the runtime from the database, and never as healthy before a tick", async () => {
    await db().delete(aiWorkerHeartbeats);
    const before = await overview.overview(admin.actor);
    expect(before.worker.status).toBe("never_run");
    expect(before.worker.lastTickAt).toBeNull();
    expect(before.settings.paused).toBe(false);

    await jobs.recordHeartbeat(system, "it-overview", {
      at: new Date(),
      tickMs: 12,
      jobsRun: 0,
      jobsFailed: 0,
      recovered: 0,
      error: null,
    });
    const after = await overview.overview(admin.actor);
    expect(after.worker.status).toBe("healthy");
    expect(after.worker.workers.map((w) => w.worker)).toContain("it-overview");

    const old = await overview.overview(
      admin.actor,
      new Date(Date.now() + 3 * 3600 * 1000),
    );
    expect(old.worker.status).toBe("stopped");
  });

  it("counts jobs and shows model use as 'not estimated' without prices", async () => {
    await enqueue();
    const data = await overview.overview(admin.actor);
    expect(data.jobs.counts.queued).toBeGreaterThanOrEqual(1);
    expect(data.model.today.costMicroUsd).toBeNull();
    expect(typeof data.model.configured).toBe("boolean");
  });

  it("is for administrators and the runtime only", async () => {
    await expectAppError(overview.overview(anonymous), "unauthenticated");
    await expectAppError(overview.overview(userActor("student")), "forbidden");
    await expectAppError(overview.overview(userActor("school")), "forbidden");
  });

  it("an administrator can pause, resume, change limits and act on a job", async () => {
    await overview.act(admin.actor, { action: "pause", reason: "test" });
    expect((await jobs.getSettings()).paused).toBe(true);
    await overview.act(admin.actor, { action: "resume" });
    expect((await jobs.getSettings()).paused).toBe(false);
    await overview.act(admin.actor, {
      action: "limits",
      maxConcurrentJobs: 3,
      maxConcurrentPerAgent: 2,
    });
    expect((await jobs.getSettings()).maxConcurrentJobs).toBe(3);

    const { id } = await enqueue();
    await overview.act(admin.actor, { action: "cancel_job", id });
    expect((await jobs.get(system, id)).status).toBe("cancelled");
    await overview.act(admin.actor, { action: "retry_job", id });
    expect((await jobs.get(system, id)).status).toBe("queued");
  });

  it("refuses an unknown or malformed action, and every non-administrator", async () => {
    await expectAppError(
      overview.act(admin.actor, { action: "delete_everything" }),
      "validation_failed",
    );
    await expectAppError(
      overview.act(admin.actor, { action: "limits", maxConcurrentJobs: 500 }),
      "validation_failed",
    );
    await expectAppError(
      overview.act(userActor("student"), { action: "pause" }),
      "forbidden",
    );
    await expectAppError(
      overview.act(anonymous, { action: "resume" }),
      "unauthenticated",
    );
  });

  it("'run now' queues one run of a schedule and does not stack", async () => {
    await jobs.ensureSchedule(system, {
      key: "it.manual",
      kind: "it.job",
      description: "Manual",
      intervalSeconds: 3600,
    });
    await overview.act(admin.actor, {
      action: "run_schedule",
      key: "it.manual",
    });
    await overview.act(admin.actor, {
      action: "run_schedule",
      key: "it.manual",
    });
    const rows = await db()
      .select()
      .from(aiAgentJobs)
      .where(eq(aiAgentJobs.dedupeKey, "schedule:it.manual"));
    expect(rows).toHaveLength(1);
    await expectAppError(
      overview.act(admin.actor, { action: "run_schedule", key: "it.nope" }),
      "not_found",
    );
  });

  it("a finding's status is changed through the same door", async () => {
    const row = await findings.raise(system, {
      kind: "it-check",
      severity: "low",
      title: "T",
      detail: "D",
      dedupeKey: "it:act",
    });
    await overview.act(admin.actor, {
      action: "finding",
      id: row.id,
      status: "acknowledged",
    });
    const [after] = await findings.list(admin.actor, {
      status: "acknowledged",
    });
    expect(after.id).toBe(row.id);
  });
});

describe("the tick route", () => {
  const SECRET = "it-secret-".padEnd(40, "x");
  const url = "http://localhost/api/v1/internal/worker/tick";
  let previous: string | undefined;

  beforeAll(() => {
    previous = process.env.CRON_SECRET;
  });
  afterAll(async () => {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
    // Remove what the real tick created: schedules, their jobs and findings.
    await db()
      .delete(aiAgentJobs)
      .where(like(aiAgentJobs.dedupeKey, "schedule:%"));
    await db()
      .delete(aiAgentSchedules)
      .where(like(aiAgentSchedules.key, "%.%"));
    await db()
      .delete(aiAgentFindings)
      .where(
        inArray(aiAgentFindings.kind, [
          "config",
          "failed-executions",
          "complaints-overdue",
          "support-stale",
          "catalogue-quality",
        ]),
      );
    await db()
      .delete(aiWorkerHeartbeats)
      .where(eq(aiWorkerHeartbeats.worker, "cron"));
  });

  const call = async (headers: Record<string, string> = {}) => {
    const { GET } = await import("@/app/api/v1/internal/worker/tick/route");
    return GET(new Request(url, { headers }));
  };

  it("does nothing and says why when no secret is configured", async () => {
    delete process.env.CRON_SECRET;
    const response = await call({ authorization: `Bearer ${SECRET}` });
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("not_configured");
  });

  it("a secret that is too short counts as none", async () => {
    process.env.CRON_SECRET = "short";
    const response = await call({ authorization: "Bearer short" });
    expect(response.status).toBe(503);
  });

  it("refuses a missing or wrong secret", async () => {
    process.env.CRON_SECRET = SECRET;
    expect((await call()).status).toBe(401);
    expect((await call({ authorization: "Bearer nope" })).status).toBe(401);
    expect((await call({ authorization: SECRET })).status).toBe(401);
    expect((await call({ authorization: `Bearer ${SECRET}x` })).status).toBe(
      401,
    );
    const refused = await call();
    expect(refused.headers.get("www-authenticate")).toBe("Bearer");
  });

  it("with the secret, runs the real schedules and records a heartbeat", async () => {
    process.env.CRON_SECRET = SECRET;
    const response = await call({ authorization: `Bearer ${SECRET}` });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body.data.error).toBeNull();
    // Every default schedule is due on first sight.
    expect(body.data.scheduled).toBe(DEFAULT_SCHEDULES.length);
    expect(body.data.ran).toBeGreaterThanOrEqual(1);
    expect(body.data.failed).toBe(0);

    const [beat] = await db()
      .select()
      .from(aiWorkerHeartbeats)
      .where(eq(aiWorkerHeartbeats.worker, "cron"));
    expect(beat).toBeDefined();
    expect(beat.lastError).toBeNull();

    // A second call straight away has nothing newly due.
    const again = await (
      await call({ authorization: `Bearer ${SECRET}` })
    ).json();
    expect(again.data.scheduled).toBe(0);
  }, 60000);
});
