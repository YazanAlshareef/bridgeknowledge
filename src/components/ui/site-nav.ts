import type { UserRole } from "@/server/domain/enums";

import type { SITE_COPY } from "./site-copy";

/**
 * Where a signed-in user's "home" is, and what to call it.
 *
 * An administrator's home is the claims queue: it is the one thing on the
 * site only they can do, and the dashboard has nothing for them. Shared by
 * the header and the footer so the two never point somewhere different.
 */
export function accountLink(
  role: UserRole,
  copy: (typeof SITE_COPY)["en"],
): { href: string; label: string } {
  switch (role) {
    case "school":
      return { href: "/school", label: copy.schoolApplications };
    case "admin":
      return { href: "/admin/claims", label: copy.schoolClaims };
    default:
      return { href: "/dashboard", label: copy.dashboard };
  }
}
