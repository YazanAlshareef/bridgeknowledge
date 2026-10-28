import { currentActor } from "@/lib/current-actor";
import { queryObject } from "@/server/http/query";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AgentRecordsService } from "@/server/services/agent-records.service";

export const dynamic = "force-dynamic";

const records = new AgentRecordsService();

/**
 * Commits and pull requests Engineering agents reported. `source: "reported"`
 * is the agent's own word; only `"github"` rows were read from GitHub.
 * Filters: `task`, `agent`, `limit`.
 */
export const GET = withErrorHandling(async (request: Request) =>
  jsonOk(
    await records.listCodeChangesFromQuery(
      await currentActor(),
      queryObject(new URL(request.url)),
    ),
    { headers: { "cache-control": "no-store" } },
  ),
);
