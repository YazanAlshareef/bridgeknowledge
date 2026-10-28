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
 * `{ "action": "pause" | "resume" | "disable" | "enable" }`. Administrators only.
 *
 * The reply's `outcome` says what the BACKEND confirmed: `pause_requested` is not
 * `paused`, and `disabled_work_in_flight` says accepted work was not stopped.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { key } = await params;
    return jsonOk(
      await registry.control(
        await currentActor(),
        key,
        await readJsonBody(request),
      ),
    );
  },
);
