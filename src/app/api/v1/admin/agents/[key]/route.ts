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

/** One agent: purpose, statuses, permitted tools, recent errors, warnings. */
export const GET = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { key } = await params;
    return jsonOk(await registry.get(await currentActor(), key), {
      headers: { "cache-control": "no-store" },
    });
  },
);

/** `{ permittedTools?, integrations?, approvalActions? }`. Policy only; connects nothing. */
export const PATCH = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { key } = await params;
    return jsonOk(
      await registry.updateConfig(
        await currentActor(),
        key,
        await readJsonBody(request),
      ),
    );
  },
);
