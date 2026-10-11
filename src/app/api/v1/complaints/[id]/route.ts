import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { ComplaintService } from "@/server/services/complaint.service";

export const dynamic = "force-dynamic";

const complaints = new ComplaintService();

type Context = { params: Promise<{ id: string }> };

/** One of the signed-in person's own complaints. Anyone else's is a 404. */
export const GET = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    return jsonOk(await complaints.getMine(await currentActor(), id), {
      headers: { "cache-control": "no-store" },
    });
  },
);
