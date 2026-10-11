import { currentActor } from "@/lib/current-actor";
import { queryObject } from "@/server/http/query";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";

export const dynamic = "force-dynamic";

const executions = new AiAgentExecutionService();

/**
 * Execution history. Filters: `agent`, `status`, `eventType`, `from`, `to`
 * (YYYY-MM-DD), `q`, `page`, `pageSize` (max 50). An unknown or repeated
 * parameter is a 422.
 */
export const GET = withErrorHandling(async (request: Request) => {
  const page = await executions.list(
    await currentActor(),
    queryObject(new URL(request.url)),
  );
  return jsonOk(page, { headers: { "cache-control": "no-store" } });
});
