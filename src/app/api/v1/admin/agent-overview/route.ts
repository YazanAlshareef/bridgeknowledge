import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";

export const dynamic = "force-dynamic";

const registry = new AiAgentRegistryService();

/**
 * The dashboard's counts, recent activity and `latestSeq`. The live view polls
 * this and refreshes the page only when `latestSeq` has moved.
 */
export const GET = withErrorHandling(async () => {
  const overview = await registry.overview(await currentActor());
  return jsonOk(overview, { headers: { "cache-control": "no-store" } });
});
