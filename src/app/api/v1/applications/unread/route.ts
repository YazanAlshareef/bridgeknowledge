import { currentActor } from "@/lib/current-actor";
import { jsonOk, withErrorHandling } from "@/server/http/responses";
import { ApplicationService } from "@/server/services/application.service";
import { MessagingService } from "@/server/services/messaging.service";

export const dynamic = "force-dynamic";

const applications = new ApplicationService();
const messaging = new MessagingService();

/**
 * Unread messages from the other side, per application the caller can see:
 * `{ "<applicationId>": 2, ... }`. Applications with none are absent.
 *
 * The same numbers as the dashboard badges, for a native app (found in
 * review: only the pages could read them). Clear one with
 * `POST /api/v1/applications/[id]/messages/read`.
 */
export const GET = withErrorHandling(async () => {
  const actor = await currentActor();
  const visible = await applications.listForActor(actor);
  const counts = await messaging.unreadCounts(
    actor,
    visible.map((application) => application.id),
  );
  return jsonOk(Object.fromEntries(counts));
});
