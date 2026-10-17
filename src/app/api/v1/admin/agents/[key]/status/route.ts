import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";

export const dynamic = "force-dynamic";

const registry = new AiAgentRegistryService();

type Context = { params: Promise<{ key: string }> };

/**
 * `{ "status": "planned" | "in_development" | "implemented" }`. Administrators only.
 * `connected` cannot be set here: only a runtime that reports earns it.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { key } = await params;
    return jsonOk(
      await registry.setImplementationStatus(
        await currentActor(),
        key,
        await readJsonBody(request),
      ),
    );
  },
);
