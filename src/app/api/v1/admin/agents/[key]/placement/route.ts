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
 * `{ "tier": "executive" | "lead" | "task", "department": string | null,
 * "parentKey": string | null }`. Administrators only. Returns the new chart.
 */
export const PUT = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());
    const { key } = await params;
    return jsonOk(
      await org.place(await currentActor(), key, await readJsonBody(request)),
    );
  },
);
