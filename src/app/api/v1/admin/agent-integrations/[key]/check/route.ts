import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AiIntegrationService } from "@/server/services/ai-integration.service";

export const dynamic = "force-dynamic";

const integrations = new AiIntegrationService();

type Context = { params: Promise<{ key: string }> };

/**
 * Try the integration for real and store the result. Administrators only. An
 * unconfigured integration is recorded as skipped, not as a pass.
 */
export const POST = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { key } = await params;
    return jsonOk(await integrations.check(await currentActor(), key));
  },
);
