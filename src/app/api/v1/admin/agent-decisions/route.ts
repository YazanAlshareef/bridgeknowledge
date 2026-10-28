import { currentActor } from "@/lib/current-actor";
import { queryObject } from "@/server/http/query";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AgentRecordsService } from "@/server/services/agent-records.service";

export const dynamic = "force-dynamic";

const records = new AgentRecordsService();

/**
 * What agents decided and why: a summary, the options weighed, the choice and a
 * short rationale. Never raw reasoning. Filters: `task`, `agent`, `limit`.
 */
export const GET = withErrorHandling(async (request: Request) =>
  jsonOk(
    await records.listDecisionsFromQuery(
      await currentActor(),
      queryObject(new URL(request.url)),
    ),
    { headers: { "cache-control": "no-store" } },
  ),
);
