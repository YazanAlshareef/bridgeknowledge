import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { ShortlistService } from "@/server/services/shortlist.service";

export const dynamic = "force-dynamic";

const shortlistService = new ShortlistService();

export const DELETE = withErrorHandling(
  async (
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
  ) => {
    const { id } = await params;
    const actor = await currentActor();
    await shortlistService.remove(actor, id);
    return jsonOk({ removed: true });
  },
);
