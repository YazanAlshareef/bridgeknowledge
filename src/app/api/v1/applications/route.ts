import { currentActor } from "@/lib/current-actor";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { ApplicationService } from "@/server/services/application.service";

export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();

export const GET = withErrorHandling(async () => {
  const actor = await currentActor();
  const data = await applicationService.listForActor(actor);
  return jsonOk(data);
});

export const POST = withErrorHandling(async (request: Request) => {
  const actor = await currentActor();
  const data = await applicationService.create(
    actor,
    await readJsonBody(request),
  );
  return jsonCreated(data);
});
