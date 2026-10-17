import { currentActor } from "@/lib/current-actor";
import { requireAgentAdmin } from "@/server/auth/ai-agent-access";
import { PRICE_PROPOSAL_STATUSES } from "@/server/domain/pricing";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { PriceProposalService } from "@/server/services/price-proposal.service";

export const dynamic = "force-dynamic";

const proposals = new PriceProposalService();

/**
 * Proposals, newest first: `?status=`. With `?courses=1` the courses a change
 * can be proposed for instead, searchable with `?q=`. Administrators only.
 */
export const GET = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());

  const actor = await currentActor();
  const params = new URL(request.url).searchParams;
  const headers = { "cache-control": "no-store" };
  if (params.get("courses") === "1") {
    return jsonOk(await proposals.listCourses(actor, params.get("q") ?? ""), {
      headers,
    });
  }
  const status = params.get("status");
  return jsonOk(
    await proposals.list(actor, {
      status: PRICE_PROPOSAL_STATUSES.find((s) => s === status),
    }),
    { headers },
  );
});

/**
 * `{ courseId, proposedPriceMinor, reason }`. The price is an integer in the
 * currency's minor unit. This only records a proposal; no price changes.
 */
export const POST = withErrorHandling(async (request: Request) => {
  requireAgentAdmin(await currentActor());
  return jsonCreated(
    await proposals.propose(await currentActor(), await readJsonBody(request)),
  );
});
