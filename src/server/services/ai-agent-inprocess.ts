import { serverEnv } from "@/lib/env";
import { systemActor } from "@/server/auth/context";
import { AppError } from "@/server/errors";

import { AiAgentExecutionService } from "./ai-agent-execution.service";
import { AiAgentRegistryService } from "./ai-agent-registry.service";

/**
 * How an agent whose code runs inside the web app starts a recorded task
 * (D-0037, D-0038). The runtime is this process, so it registers itself the
 * first time it is really used; after that every request is one execution.
 *
 * All of that happens only when AI_AGENTS_ENABLED=true (D-0059). Off, which is
 * the default, nothing here registers a runtime, writes a record or reaches a
 * model: every caller gets the same refusal a switched-off agent gives. This is
 * the single door, so a new caller cannot connect an agent by accident.
 *
 * A paused, disabled or not-yet-implemented agent refuses, and the caller says
 * so to the visitor instead of answering anyway.
 */

export type Refusal = "disabled" | "paused" | "not_implemented";

const registry = new AiAgentRegistryService();
export const executions = new AiAgentExecutionService();
const connectedKeys = new Set<string>();

/** True only when the deployment has switched the in-process agents on. */
export function agentsEnabled(): boolean {
  return serverEnv().AI_AGENTS_ENABLED;
}

export function runtimeActor(agentKey: string) {
  return systemActor(`ai-agent:${agentKey}`);
}

export async function beginTask(input: {
  agentKey: string;
  runtimeLabel: string;
  description: string;
  intendedOutcome: string;
  inputSummary: string;
  firstStep: string;
}): Promise<
  { ok: true; executionId: string } | { ok: false; reason: Refusal }
> {
  // Before anything is written: a switched-off agent leaves no trace.
  if (!agentsEnabled()) return { ok: false, reason: "disabled" };
  const actor = runtimeActor(input.agentKey);
  await registry.ensurePlanned(actor);
  for (let retried = false; ; retried = true) {
    try {
      if (!connectedKeys.has(input.agentKey)) {
        await registry.registerRuntime(actor, input.agentKey, {
          label: input.runtimeLabel,
        });
        connectedKeys.add(input.agentKey);
      }
      const { executionId } = await executions.createTask(actor, {
        agentKey: input.agentKey,
        description: input.description,
        intendedOutcome: input.intendedOutcome,
        trigger: { kind: "api" },
        inputSummary: input.inputSummary,
      });
      try {
        await executions.start(actor, executionId, {
          currentStep: input.firstStep,
        });
      } catch (error) {
        // Paused or disabled between creating the task and starting it: do not
        // leave a queued run nobody will ever pick up (it would also stop a
        // pause from ever completing).
        await executions
          .acknowledgeCancel(actor, executionId, {
            summary: "Not started: the agent stopped taking tasks.",
          })
          .catch(() => undefined);
        throw error;
      }
      return { ok: true, executionId };
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== "conflict")
        throw error;
      const reason = (error.details as { reason?: string } | undefined)?.reason;
      if (
        reason === "not_implemented" &&
        connectedKeys.has(input.agentKey) &&
        !retried
      ) {
        // This process thought it was connected and the registry says not (the
        // database was reset): register again, once.
        connectedKeys.delete(input.agentKey);
        continue;
      }
      if (reason === "paused" || reason === "not_implemented")
        return { ok: false, reason };
      // `registerRuntime` refuses a disabled agent with a plain conflict.
      return { ok: false, reason: "disabled" };
    }
  }
}
