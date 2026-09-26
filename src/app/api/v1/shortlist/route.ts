import { currentActor } from "@/lib/current-actor";
import {
  jsonCreated,
  jsonOk,
  withErrorHandling,
} from "@/server/http/responses";
import { ShortlistService } from "@/server/services/shortlist.service";

export const dynamic = "force-dynamic";

const shortlistService = new ShortlistService();

export const GET = withErrorHandling(async () => {
  const actor = await currentActor();
  const data = await shortlistService.list(actor);
  return jsonOk(data);
});

export const POST = withErrorHandling(async (request: Request) => {
  const actor = await currentActor();
  await shortlistService.add(actor, await request.json());
  return jsonCreated({ saved: true });
});
