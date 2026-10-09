import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";

export const dynamic = "force-dynamic";

const executions = new AiAgentExecutionService();

type Context = { params: Promise<{ id: string }> };

/**
 * Ask for an execution to stop. A task that has not started is cancelled at once
 * (`cancelled`); anything started is only flagged (`cancel_requested`): the agent
 * must acknowledge, and an action already under way is not undone.
 */
export const POST = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(await executions.requestCancel(await currentActor(), id));
  },
);
