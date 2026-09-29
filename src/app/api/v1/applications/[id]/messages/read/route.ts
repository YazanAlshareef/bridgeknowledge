import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { MessagingService } from "@/server/services/messaging.service";

export const dynamic = "force-dynamic";

const messagingService = new MessagingService();

type Context = { params: Promise<{ id: string }> };

/**
 * Mark the application's thread as read up to now, for the caller. A POST
 * because it changes state; reading the thread (GET) never does.
 */
export const POST = withErrorHandling(
  async (_request: Request, { params }: Context) => {
    const { id } = await params;
    await messagingService.markRead(await currentActor(), id);
    return jsonOk({ read: true });
  },
);
