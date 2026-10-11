import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { ComplaintService } from "@/server/services/complaint.service";

export const dynamic = "force-dynamic";

const complaints = new ComplaintService();

/** Every complaint, most severe first. `?status=` filters. Administrators only. */
export const GET = withErrorHandling(async (request: Request) => {
  const status = new URL(request.url).searchParams.get("status") ?? undefined;
  return jsonOk(await complaints.listAll(await currentActor(), status), {
    headers: { "cache-control": "no-store" },
  });
});
