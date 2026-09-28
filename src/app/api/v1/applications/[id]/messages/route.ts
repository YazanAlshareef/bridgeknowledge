import { currentActor } from "@/lib/current-actor";
import {
  jsonCreated,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { MessagingService } from "@/server/services/messaging.service";

export const dynamic = "force-dynamic";

const messagingService = new MessagingService();

type Context = { params: Promise<{ id: string }> };

/** The thread for one application, oldest first. 404 if not yours. */
export const GET = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    const actor = await currentActor();
    return jsonOk(await messagingService.listForApplication(actor, id));
  },
);

/**
 * Send `{ body }` into the application's thread. Responds with the whole
 * thread, so a client replaces its copy rather than appending locally and
 * drifting from what the server stored.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: Context) => {
    const { id } = await params;
    const actor = await currentActor();
    return jsonCreated(
      await messagingService.send(actor, id, await readJsonBody(request)),
    );
  },
);
