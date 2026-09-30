import type { UserRole } from "./enums";

/**
 * The account types that keep a shortlist (the ones the Save button is for).
 * School and admin accounts have none: nothing for them to save, count or
 * compare, so the header and footer do not offer them a way to it.
 */
export const SHORTLIST_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  "student",
  "parent",
  "agent",
]);

export function canKeepShortlist(role: UserRole): boolean {
  return SHORTLIST_ROLES.has(role);
}
