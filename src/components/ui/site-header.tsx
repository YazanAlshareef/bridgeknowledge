import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { settle } from "@/lib/settle";
import { anonymousActor } from "@/server/auth/context";
import { canKeepShortlist } from "@/server/domain/shortlist";
import { DestinationsService } from "@/server/services/destinations.service";
import { MessagingService } from "@/server/services/messaging.service";
import { ShortlistService } from "@/server/services/shortlist.service";

import { SiteHeaderView } from "./site-header-view";

const destinationsService = new DestinationsService();
const shortlistService = new ShortlistService();
const messagingService = new MessagingService();

/**
 * The site's primary navigation, mounted by the root layout.
 *
 * A server component, so it renders the signed-in state, the menus' contents
 * and the two extras on the first paint. For a visitor it costs one catalogue
 * read and nothing else; a signed-in user adds two bounded queries (a count
 * of saved schools and an "is anything unread" existence check, both in the
 * service layer, both scoped to the actor).
 *
 * Nothing here may take the site down. A failure in the root layout is not
 * caught by `app/error.tsx`; it replaces the whole document. So the catalogue
 * and the two extras are read with `Promise.allSettled` and degrade: no
 * catalogue means Destinations and Courses become plain links to the search;
 * no count means a heart without a number; no unread answer means no dot.
 * The reason is logged (its class and code, never its message).
 */
export async function SiteHeader({ locale }: { locale: Locale }) {
  const actor = await currentActor();
  const user = actor.kind === "user" ? actor : null;

  const [catalogueResult, savedResult, unreadResult] = await Promise.allSettled(
    [
      destinationsService.list(anonymousActor),
      user && canKeepShortlist(user.role)
        ? shortlistService.countSavedSchools(user)
        : Promise.resolve(null),
      user ? messagingService.hasUnread(user) : Promise.resolve(false),
    ],
  );

  const catalogue = settle(catalogueResult, null, "header catalogue");
  const savedCount = settle(
    savedResult,
    // The heart stays for accounts that keep a shortlist; only its number is lost.
    user && canKeepShortlist(user.role) ? 0 : null,
    "header saved count",
  );
  const hasUnread = settle(unreadResult, false, "header unread flag");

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
