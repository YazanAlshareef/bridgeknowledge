import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import {
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { PriceProposalService } from "@/server/services/price-proposal.service";

export const dynamic = "force-dynamic";

const proposals = new PriceProposalService();

type Context = { params: Promise<{ id: string }> };

/**
 * `{ action: "approve" | "reject" | "apply" | "withdraw", note? }`. A large
 * change needs a note to be approved. `apply` changes the course's price only
 * if it is still what it was when proposed. Administrators only.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    requireAgentAdmin(await currentActor());

    const { id } = await params;
    return jsonOk(
      await proposals.act(
        await currentActor(),
        id,
        await readJsonBody(request),
      ),
    );
  },
);
