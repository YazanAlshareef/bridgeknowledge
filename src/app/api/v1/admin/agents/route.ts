import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";

export const dynamic = "force-dynamic";

const registry = new AiAgentRegistryService();

/** Every registered AI agent with its derived runtime status. Administrators only. */
export const GET = withErrorHandling(async () => {
  const agents = await registry.list(await currentActor());
  return jsonOk(agents, { headers: { "cache-control": "no-store" } });
});
