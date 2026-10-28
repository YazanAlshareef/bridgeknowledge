import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import { AI_APPROVAL_STATUSES } from "@/server/domain/ai-agents";
import { validationFailed } from "@/server/errors";
import { queryObject } from "@/server/http/query";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { AiAgentApprovalService } from "@/server/services/ai-agent-approval.service";

export const dynamic = "force-dynamic";

const approvals = new AiAgentApprovalService();

/** The approval queue, pending first. Optional `status`. */
export const GET = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());

  const params = queryObject(new URL(request.url));
  const { status, ...rest } = params;
  if (Object.keys(rest).length > 0) {
    throw validationFailed("Only the status parameter is accepted.");
  }
  if (
    status !== undefined &&
    !(AI_APPROVAL_STATUSES as readonly string[]).includes(status)
  ) {
    throw validationFailed("Unknown status.");
  }
  const rows = await approvals.list(await currentActor(), {
    status: status as (typeof AI_APPROVAL_STATUSES)[number] | undefined,
  });
  return jsonOk(rows, { headers: { "cache-control": "no-store" } });
});
