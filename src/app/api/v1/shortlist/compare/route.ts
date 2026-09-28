import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { ShortlistService } from "@/server/services/shortlist.service";

export const dynamic = "force-dynamic";

const shortlistService = new ShortlistService();

/**
 * The signed-in user's saved schools in the search-result shape, one per
 * school, for a side-by-side comparison. 401 for an anonymous caller.
 */
export const GET = withErrorHandling(async () => {
  const actor = await currentActor();
  return jsonOk(await shortlistService.compare(actor));
});
