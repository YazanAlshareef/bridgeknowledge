import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { anonymousActor, type Actor } from "@/server/auth/context";
import { ApplicationService } from "@/server/services/application.service";
import { DestinationsService } from "@/server/services/destinations.service";
import { MessagingService } from "@/server/services/messaging.service";
import { ShortlistService } from "@/server/services/shortlist.service";

import { SiteHeaderView } from "./site-header-view";

const destinationsService = new DestinationsService();
const shortlistService = new ShortlistService();
const applicationService = new ApplicationService();
const messagingService = new MessagingService();

/** The account types that keep a shortlist (the ones the Save button is for). */
const SAVING_ROLES = new Set(["student", "parent", "agent"]);

/**
 * How many distinct schools the user has saved. One entry per school, as the
 * comparison page counts them: a school saved for two courses is one.
 */
async function savedSchools(actor: Extract<Actor, { kind: "user" }>) {
  if (!SAVING_ROLES.has(actor.role)) return null;
  const entries = await shortlistService.list(actor);
  return new Set(entries.map((entry) => entry.school.id)).size;
}

/**
 * Whether any application the user can see has a message from the other side
 * they have not read. The same two calls, and the same access rules, as
 * `GET /api/v1/applications/unread`.
 */
async function hasUnreadMessages(actor: Extract<Actor, { kind: "user" }>) {
  const visible = await applicationService.listForActor(actor);
  if (visible.length === 0) return false;
  const counts = await messagingService.unreadCounts(
    actor,
    visible.map((application) => application.id),
  );
  return [...counts.values()].some((count) => count > 0);
}

/**
 * The site's primary navigation, mounted by the root layout.
 *
 * A server component, so it renders the signed-in state, the menus' contents
 * and the two counts on the first paint. For a visitor it costs one catalogue
 * read and nothing else; for a signed-in user, the saved count and the unread
 * flag run alongside it.
 */
export async function SiteHeader({ locale }: { locale: Locale }) {
  const [actor, catalogue] = await Promise.all([
    currentActor(),
    destinationsService.list(anonymousActor),
  ]);

  const user = actor.kind === "user" ? actor : null;
  const [savedCount, hasUnread] = user
    ? await Promise.all([savedSchools(user), hasUnreadMessages(user)])
    : [null, false];

  return (
    <SiteHeaderView
      locale={locale}
      catalogue={catalogue}
      role={user?.role ?? null}
      savedCount={savedCount}
      hasUnread={hasUnread}
    />
  );
}
