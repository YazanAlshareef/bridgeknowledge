import type { UserRole } from "./enums";

/**
 * The account types the site OFFERS a shortlist to (the ones the Save button
 * is for): the header shows the Saved link and count, and the footer the
 * Saved schools link, to these roles only.
 *
 * Presentation only. `ShortlistService` does not enforce it: `add`, `list`,
 * `compare` and `remove` take any signed-in account, so a school or admin
 * account that calls `POST /api/v1/shortlist` can still save. Only
 * `countSavedSchools` follows it (0 for the other roles).
 */
export const SHORTLIST_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  "student",
  "parent",
  "agent",
]);

export function canKeepShortlist(role: UserRole): boolean {
  return SHORTLIST_ROLES.has(role);
}
