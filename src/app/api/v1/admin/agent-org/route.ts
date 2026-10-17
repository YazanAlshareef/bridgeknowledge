import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AgentOrgService } from "@/server/services/agent-org.service";

export const dynamic = "force-dynamic";

const org = new AgentOrgService();

/**
 * The organisation: every agent with its tier, department, parent, prohibited
 * actions, derived runtime status and open work, plus the chart. Administrators only.
 */
export const GET = withErrorHandling(async () =>
  jsonOk(await org.roster(await currentActor()), {
    headers: { "cache-control": "no-store" },
  }),
);
