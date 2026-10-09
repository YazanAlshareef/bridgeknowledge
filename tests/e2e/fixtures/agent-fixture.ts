/**
 * A real runtime's worth of activity for the Control Room end-to-end tests.
 *
 *   pnpm e2e:agent add
 *   pnpm e2e:agent remove
 *
 * There is no ingestion route for an out-of-process agent (D-0036), so a test
 * cannot report activity over HTTP. This script reports it the way a runtime
 * does: it makes one clearly named test agent (`zz-e2e-agent`) and drives it
 * through the same reporter the platform offers: a connection, a task that
 * waits for approval of a sensitive action, and a task that fails. The planned
 * agents are never touched. `remove` deletes it all (the activity log is
 * append-only, so it says so out loud, as a retention job would) and is
 * idempotent; `add` starts from a clean slate and prints the ids as JSON.
 */
import { eq, inArray, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import {
  aiAgentApprovals,
  aiAgentEvents,
  aiAgentExecutions,
  aiAgents,
} from "@/server/db/schema";
import { createAgentReporter } from "@/server/services/ai-agent-reporter";

const KEY = "zz-e2e-agent";

async function remove(): Promise<void> {
  const [agent] = await db()
    .select({ id: aiAgents.id })
    .from(aiAgents)
    .where(eq(aiAgents.key, KEY));
  if (!agent) return;
  await db().transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('bk.allow_event_purge', 'on', true)`,
    );
    const ids = [agent.id];
    await tx.delete(aiAgentEvents).where(inArray(aiAgentEvents.agentId, ids));
    await tx
      .delete(aiAgentApprovals)
      .where(inArray(aiAgentApprovals.agentId, ids));
    await tx
      .delete(aiAgentExecutions)
      .where(inArray(aiAgentExecutions.agentId, ids));
    await tx.delete(aiAgents).where(inArray(aiAgents.id, ids));
  });
}

async function add(): Promise<void> {
  await remove();
  await db()
    .insert(aiAgents)
    .values({
      key: KEY,
      nameEn: "E2E test agent",
      nameAr: "وكيل اختبار",
      purposeEn: "Made by the end-to-end tests. Not a real agent.",
      purposeAr: "من صنع اختبارات الواجهة. مو وكيل حقيقي.",
      implementationStatus: "implemented",
      permittedTools: ["content.draft", "email.send_marketing"],
    });
  const reporter = createAgentReporter(KEY);
  await reporter.connect("e2e-runtime");

  const waiting = await reporter.startTask({
    description: "Send the autumn newsletter",
    intendedOutcome: "The newsletter reaches subscribers",
  });
  await waiting.start({ currentStep: "Drafting" });
  await waiting.progress({
    message: "Draft ready",
    currentStep: "Waiting for sign-off",
    nextStep: "Send to subscribers",
  });
  const { approvalId } = await waiting.requestApproval({
    actionKey: "email.send_marketing",
    description: "Send the autumn newsletter to all subscribers",
    payloadSummary: "Audience: subscribers, contact j***@example.com",
  });

  const failing = await reporter.startTask({
    description: "Draft the winter post",
  });
  await failing.start({});
  await failing.fail({ error: "The drafting service did not answer" });

  process.stdout.write(
    JSON.stringify({
      agentKey: KEY,
      waitingExecutionId: waiting.executionId,
      failedExecutionId: failing.executionId,
      approvalId,
    }) + "\n",
  );
}

const action = process.argv[2];
(action === "add"
  ? add()
  : action === "remove"
    ? remove()
    : Promise.reject(new Error("Usage: agent-fixture.ts add|remove"))
)
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
