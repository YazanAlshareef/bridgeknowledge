import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AiIntegrationService } from "@/server/services/ai-integration.service";

export const dynamic = "force-dynamic";

const integrations = new AiIntegrationService();

/** Every integration an agent may depend on, with what can honestly be said about it. */
export const GET = withErrorHandling(async () => {
  return jsonOk(await integrations.list(await currentActor()), {
    headers: { "cache-control": "no-store" },
  });
});
