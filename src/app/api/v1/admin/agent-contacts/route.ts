import { currentActor } from "@/lib/current-actor";
import { queryObject } from "@/server/http/query";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AgentRecordsService } from "@/server/services/agent-records.service";

export const dynamic = "force-dynamic";

const records = new AgentRecordsService();

/**
 * Whom agents contacted. Only `display: "sent"` rows were sent; everything
 * else is a draft or a request that was not delivered. Filters: `task`,
 * `agent`, `status`, `limit`.
 */
export const GET = withErrorHandling(async (request: Request) =>
  jsonOk(
    await records.listContactsFromQuery(
      await currentActor(),
      queryObject(new URL(request.url)),
    ),
    { headers: { "cache-control": "no-store" } },
  ),
);
