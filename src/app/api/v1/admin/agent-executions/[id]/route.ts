import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";

export const dynamic = "force-dynamic";

const executions = new AiAgentExecutionService();

type Context = { params: Promise<{ id: string }> };

/** One execution with its timeline, approvals and attempts. */
export const GET = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(await executions.get(await currentActor(), id), {
      headers: { "cache-control": "no-store" },
    });
  },
);
