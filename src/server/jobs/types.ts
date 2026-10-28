import type { Actor } from "@/server/auth/context";
import type { JobRow } from "@/server/services/agent-jobs.service";

/**
 * What a background job handler receives and returns (D-0046).
 *
 * A handler is plain code with one job. It never claims, retries or records its
 * own outcome: the worker does that, so every job is recorded the same way and
 * a handler cannot forget to.
 */

export interface JobContext {
  job: JobRow;
  /** The actor the handler must use for service calls. Never an end user. */
  actor: Actor;
  now: Date;
  /**
   * Aborted when the job times out or an administrator cancels it. A handler
   * that loops or waits must check it between steps and stop.
   */
  signal: AbortSignal;
}

export interface JobResult {
  /** One line, no personal data. Shown in the Control Room. */
  summary: string;
}

export interface JobHandler {
  /** Matches `ai_agent_jobs.kind`. */
  kind: string;
  /** The agent this work belongs to, or null for platform maintenance. */
  agentKey: string | null;
  /** Shown as the task description in the Control Room. */
  description: string;
  run(context: JobContext): Promise<JobResult>;
}

/** Throw this when retrying cannot help (bad input, a missing record). */
export class PermanentJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermanentJobError";
  }
}
