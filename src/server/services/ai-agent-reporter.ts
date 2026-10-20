import { systemActor, type Actor } from "@/server/auth/context";
import {
  AiAgentExecutionService,
  type ExecutionSignal,
} from "@/server/services/ai-agent-execution.service";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";

/**
 * The interface an AI agent uses to report what it does (D-0036).
 *
 * This is NOT an agent framework. Nothing here decides what an agent does, calls
 * a model or schedules work: it only RECORDS, and it ENFORCES the rules the
 * control room shows (a permitted tool list, approval for sensitive actions, a
 * pause or disable the agent must respect). A future agent, whatever runs it,
 * reports through this and nothing else.
 *
 * It is a plain in-process module. There is deliberately no HTTP route for it:
 * a route would need a way to authenticate a machine, which does not exist yet,
 * and an unauthenticated one would let anyone forge an agent's activity.
 *
 * The honest reading of the API:
 *  - `progress({ nextStep })` shows a next step only because the agent said so.
 *  - `progress({ progress })` shows a percentage only because the agent gave
 *    real numbers. Omit both and the UI says "not reported".
 *  - Every call returns an `ExecutionSignal`. If `cancelRequested` is true, or
 *    `agentControl` is not `active`, the agent should wrap up and then call
 *    `acknowledgeCancel` (or finish normally). Nothing stops it from outside.
 */

export interface TaskReporter {
  readonly executionId: string;
  /** queued -> running. */
  start(input?: {
    currentStep?: string;
    nextStep?: string;
  }): Promise<ExecutionSignal>;
  progress(input: {
    message: string;
    currentStep?: string | null;
    nextStep?: string | null;
    lastAction?: string | null;
    progress?: { current: number; total: number } | null;
    waitingOn?: "tool" | "service" | null;
    waitingDetail?: string | null;
  }): Promise<ExecutionSignal>;
  /**
   * Run a tool through the gate: refused if not permitted, refused without an
   * approval when one is needed, and the result is recorded either way.
   */
  runTool<T>(
    input: {
      toolKey: string;
      approvalId?: string;
      integration?: string;
      summary?: string;
      input?: unknown;
    },
    action: () => Promise<T>,
  ): Promise<T>;
  /** Ask a person. Returns the approval to poll with `resume`. */
  requestApproval(input: {
    actionKey: string;
    description: string;
    payloadSummary?: string;
    ttlMinutes?: number;
  }): Promise<{ approvalId: string }>;
  /** Where the approval stands. `approved` puts the execution back to running. */
  resume(approvalId: string): Promise<{
    decision: "approved" | "rejected" | "cancelled" | "pending" | "expired";
  }>;
  succeed(input?: {
    outputSummary?: string;
    usage?: {
      inputTokens: number;
      outputTokens: number;
      estimatedCostMicroUsd?: number;
      source: string;
    };
  }): Promise<void>;
  fail(input: {
    error: string;
    usage?: {
      inputTokens: number;
      outputTokens: number;
      estimatedCostMicroUsd?: number;
      source: string;
    };
  }): Promise<void>;
  acknowledgeCancel(input?: { summary?: string }): Promise<void>;
}

export interface AgentRunReporter {
  /** Say a runtime is attached. The only way an agent becomes `connected`. */
  connect(label?: string): Promise<void>;
  /** Register a task. Throws if the agent is planned, paused or disabled. */
  startTask(input: {
    taskId?: string;
    description: string;
    intendedOutcome?: string;
    trigger?: { kind: "manual" | "schedule" | "event" | "api"; ref?: string };
    inputSummary?: string;
  }): Promise<TaskReporter>;
}

export function createAgentReporter(agentKey: string): AgentRunReporter {
  const actor: Actor = systemActor(`ai-agent:${agentKey}`);
  const registry = new AiAgentRegistryService();
  const executions = new AiAgentExecutionService();

  const forExecution = (executionId: string): TaskReporter => ({
    executionId,
    start: (input) => executions.start(actor, executionId, input ?? {}),
    progress: (input) => executions.progress(actor, executionId, input),
    runTool: (input, action) =>
      executions.runTool(actor, executionId, input, action),
    requestApproval: async (input) => {
      const { approvalId } = await executions.requestApproval(
        actor,
        executionId,
        input,
      );
      return { approvalId };
    },
    resume: (approvalId) =>
      executions.resumeAfterApproval(actor, executionId, approvalId),
    succeed: (input) => executions.succeed(actor, executionId, input ?? {}),
    fail: (input) => executions.fail(actor, executionId, input),
    acknowledgeCancel: (input) =>
      executions.acknowledgeCancel(actor, executionId, input ?? {}),
  });

  return {
    connect: (label) =>
      registry.registerRuntime(actor, agentKey, label ? { label } : {}),
    startTask: async (input) => {
      const { executionId } = await executions.createTask(actor, {
        agentKey,
        ...input,
      });
      return forExecution(executionId);
    },
  };
}
