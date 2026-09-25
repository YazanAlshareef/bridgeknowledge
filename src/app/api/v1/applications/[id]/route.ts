import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { ApplicationService } from "@/server/services/application.service";

export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();

export const GET = withErrorHandling(
  async (
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
  ) => {
    const { id } = await params;
    const actor = await currentActor();
    const data = await applicationService.getById(actor, id);
    return jsonOk(data);
  },
);
