import { systemActor } from "@/server/auth/context";
import { PermanentJobError, type JobHandler } from "@/server/jobs/types";
import { redactSummary } from "@/server/security/redact";

import {
  AgentJobService,
  type JobRow,
  type RecoveredJob,
} from "./agent-jobs.service";
import {
  agentsEnabled,
  beginTask,
  executions,
  runtimeActor,
} from "./ai-agent-inprocess";

/**
 * The worker (D-0046): one `tick()` recovers dead work, turns due schedules
 * into jobs, then claims and runs jobs until its time budget is nearly used.
 *
 * It holds no state between ticks. That is the point: the host may run it from
 * a scheduler call, a cron, a GitHub Action or a long-lived process, and may
 * kill it at any moment; the database says what happened and what is left.
 *
 * Every job is recorded the same way, here, not by its handler:
 *  - an agent's job is also an execution in the Control Room;
 *  - success, retry, permanent failure, timeout and cancellation are distinct
 *    outcomes, each stored with a redacted reason.
 */

export interface TickResult {
  worker: string;
  startedAt: Date;
  durationMs: number;
  recovered: number;
  scheduled: number;
  ran: number;
  succeeded: number;
  retried: number;
  failed: number;
  cancelled: number;
  error: string | null;
}

export interface TickOptions {
  worker?: string;
  /** Wall-clock budget. The tick claims no new job when little of it is left. */
  budgetMs?: number;
  clock?: () => Date;
}

type Outcome = "succeeded" | "retried" | "failed" | "cancelled";

/** Time kept back at the end of a tick for recording results and the heartbeat. */
const RESERVE_MS = 5_000;
const CANCEL_POLL_MS = 2_000;

class TimedOut extends Error {}
class Cancelled extends Error {}

export class AgentWorkerService {
  private readonly actor = systemActor("worker");

  constructor(
    private readonly handlers: ReadonlyMap<string, JobHandler>,
    private readonly jobs: AgentJobService = new AgentJobService(),
  ) {}

  async tick(options: TickOptions = {}): Promise<TickResult> {
    const clock = options.clock ?? (() => new Date());
    const worker = options.worker ?? "tick";
    const budgetMs = options.budgetMs ?? 40_000;
    const startedAt = clock();
    const startedMs = Date.now();
    const result: TickResult = {
      worker,
      startedAt,
      durationMs: 0,
      recovered: 0,
      scheduled: 0,
      ran: 0,
      succeeded: 0,
      retried: 0,
      failed: 0,
      cancelled: 0,
      error: null,
    };

    try {
      const recovered = await this.jobs.recoverExpired(this.actor, clock());
      result.recovered = recovered.length;
      await this.closeAbandonedExecutions(recovered);

      result.scheduled = await this.jobs.enqueueDueSchedules(
        this.actor,
        clock(),
      );

      while (Date.now() - startedMs < budgetMs - RESERVE_MS) {
        const job = await this.jobs.claimNext(this.actor, worker, clock());
        if (!job) break;
        result.ran += 1;
        const outcome = await this.runOne(job, worker, clock);
        result[outcome] += 1;
      }
    } catch (error) {
      // The tick itself failed (for example the database was unreachable).
      // Say so in the heartbeat and in the response; do not throw away what
      // was already recorded.
      result.error = describe(error);
    } finally {
      result.durationMs = Date.now() - startedMs;
      await this.jobs
        .recordHeartbeat(this.actor, worker, {
          at: startedAt,
          tickMs: result.durationMs,
          jobsRun: result.ran,
          jobsFailed: result.failed,
          recovered: result.recovered,
          error: result.error,
        })
        .catch((error: unknown) => {
          result.error ??= describe(error);
        });
    }
    return result;
  }

  /** A dead attempt left its execution open: close it so it does not look alive. */
  private async closeAbandonedExecutions(
    recovered: readonly RecoveredJob[],
  ): Promise<void> {
    for (const item of recovered) {
      if (!item.executionId || !item.agentKey) continue;
      await executions
        .fail(runtimeActor(item.agentKey), item.executionId, {
          error: "The worker stopped before this attempt finished.",
        })
        .catch(() => undefined);
    }
  }

  private async runOne(
    job: JobRow,
    worker: string,
    clock: () => Date,
  ): Promise<Outcome> {
    const handler = this.handlers.get(job.kind);
    if (!handler || handler.agentKey !== job.agentKey) {
      await this.jobs.fail(
        this.actor,
        job.id,
        worker,
        "No handler is registered for this kind of job.",
        { retryable: false },
        clock(),
      );
      return "failed";
    }

    let executionId: string | null = null;
    const agentActor = job.agentKey ? runtimeActor(job.agentKey) : null;
    if (job.agentKey && agentActor) {
      const begun = await beginTask({
        agentKey: job.agentKey,
        runtimeLabel: "background worker",
        description: handler.description,
        intendedOutcome: `Run ${job.kind} and record the result.`,
        inputSummary: `Background job, attempt ${job.attempts} of ${job.maxAttempts}.`,
        firstStep: "Started by the background worker.",
      });
      if (!begun.ok) {
        // Agents switched off by the deployment is not a passing fault: retrying
        // cannot help until someone sets AI_AGENTS_ENABLED (D-0059).
        const off = !agentsEnabled();
        const message = off
          ? "Agents are switched off: AI_AGENTS_ENABLED is not true."
          : `The agent is not accepting tasks (${begun.reason}).`;
        const fate = await this.jobs.fail(
          this.actor,
          job.id,
          worker,
          message,
          { retryable: !off },
          clock(),
        );
        return fate === "failed" ? "failed" : "retried";
      }
      executionId = begun.executionId;
      await this.jobs.linkExecution(this.actor, job.id, executionId);
    }

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new TimedOut()),
      Math.max(1_000, job.timeoutSeconds * 1000 - 500),
    );
    const poller = setInterval(() => {
      this.jobs
        .isCancelRequested(job.id)
        .then((requested) => {
          if (requested) controller.abort(new Cancelled());
        })
        .catch(() => undefined);
    }, CANCEL_POLL_MS);

    const aborted = new Promise<never>((_, reject) => {
      controller.signal.addEventListener(
        "abort",
        () => reject(controller.signal.reason),
        { once: true },
      );
    });

    try {
      const outcome = await Promise.race([
        handler.run({
          job,
          actor: this.actor,
          now: clock(),
          signal: controller.signal,
        }),
        aborted,
      ]);
      await this.jobs.complete(
        this.actor,
        job.id,
        worker,
        outcome.summary,
        clock(),
      );
      if (executionId && agentActor) {
        await executions
          .succeed(agentActor, executionId, { outputSummary: outcome.summary })
          .catch(() => undefined);
      }
      return "succeeded";
    } catch (error) {
      if (error instanceof Cancelled) {
        await this.jobs.acknowledgeCancel(this.actor, job.id, worker, clock());
        if (executionId && agentActor) {
          await executions
            .acknowledgeCancel(agentActor, executionId, {
              summary: "Cancelled by an administrator.",
            })
            .catch(() => undefined);
        }
        return "cancelled";
      }
      const timedOut = error instanceof TimedOut;
      const permanent = error instanceof PermanentJobError;
      const message = timedOut
        ? `The job did not finish within ${job.timeoutSeconds} seconds.`
        : describe(error);
      const fate = await this.jobs.fail(
        this.actor,
        job.id,
        worker,
        message,
        { retryable: !permanent },
        clock(),
      );
      if (executionId && agentActor) {
        await executions
          .fail(agentActor, executionId, { error: message })
          .catch(() => undefined);
      }
      return fate === "retry" ? "retried" : "failed";
    } finally {
      clearTimeout(timer);
      clearInterval(poller);
    }
  }
}

/** A safe one-line description of an error: its class and a redacted message. */
function describe(error: unknown): string {
  if (error instanceof Error) {
    return (
      redactSummary(`${error.name}: ${error.message}`, 400) ?? "The job failed."
    );
  }
  return "The job failed.";
}
