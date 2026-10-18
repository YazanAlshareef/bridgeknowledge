import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AgentOrgService } from "@/server/services/agent-org.service";

export const dynamic = "force-dynamic";

const org = new AgentOrgService();

type Context = { params: Promise<{ key: string }> };

/**
 * `{ "prohibitedActions": string[] }`. Administrators only. A prohibited action
 * wins over a permitted one, and the two lists may not overlap.
 */
export const PUT = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());
    const { key } = await params;
    return jsonOk(
      await org.setProhibitedActions(
        await currentActor(),
        key,
        await readJsonBody(request),
      ),
    );
  },
);
