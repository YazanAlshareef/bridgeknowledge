import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { AiAgentApprovalService } from "@/server/services/ai-agent-approval.service";

export const dynamic = "force-dynamic";

const approvals = new AiAgentApprovalService();

type Context = { params: Promise<{ id: string }> };

/**
 * `{ "decision": "approve" | "reject" | "cancel", "note"?: string }`.
 * Administrators only. This is the ONLY way an approval becomes approved.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { id } = await params;
    return jsonOk(
      await approvals.decide(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
