import { currentActor } from "@/lib/current-actor";
import { queryObject } from "@/server/http/query";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";

export const dynamic = "force-dynamic";

const executions = new AiAgentExecutionService();

/** The activity feed, newest first. Filters: `agent`, `eventType`, `from`, `to`, `page`, `pageSize` (max 100). */
export const GET = withErrorHandling(async (request: Request) => {
  const page = await executions.listEvents(
    await currentActor(),
    queryObject(new URL(request.url)),
  );
  return jsonOk(page, { headers: { "cache-control": "no-store" } });
});
