import { currentActor } from "@/lib/current-actor";
import { jsonCreated, withErrorHandling } from "@/server/http/responses";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";

export const dynamic = "force-dynamic";

const executions = new AiAgentExecutionService();

type Context = { params: Promise<{ id: string }> };

/** Queue a NEW attempt of a failed execution. The failed one is kept as it was. */
export const POST = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonCreated(await executions.retry(await currentActor(), id));
  },
);
