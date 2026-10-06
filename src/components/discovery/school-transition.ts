/**
 * The names a school card and the school page's header share while one morphs
 * into the other (a same-document view transition, W8).
 *
 * A `view-transition-name` must be unique on the page, so each is made from the
 * school's id: two cards can never collide, and the page being left and the
 * page being entered agree on what to call the same school. They are set from
 * script only for the duration of the transition (`src/lib/view-transition.ts`)
 * and are never in markup or a stylesheet.
 */
export function schoolTransitionNames(schoolId: string): {
  media: string;
  name: string;
} {
  // A CSS identifier: letters, digits, hyphen, underscore. The prefix keeps it
  // from starting with a digit.
  const safe = schoolId.replace(/[^A-Za-z0-9_-]/g, "");
  return { media: `bk-school-${safe}-media`, name: `bk-school-${safe}-name` };
}

/**
 * Which school's card started the transition now running, so the page that
 * mounts can tell whether it is the one being morphed to. Module state is
 * enough: the card and the page share one client bundle, and a full page load
 * (where there is no transition to join) starts it empty.
 */
let pendingSchoolId: string | null = null;

export function rememberSchoolTransition(schoolId: string) {
  pendingSchoolId = schoolId;
}

/** True once, for the school whose card started the transition. */
export function takeSchoolTransition(schoolId: string): boolean {
  const matches = pendingSchoolId === schoolId;
  pendingSchoolId = null;
  return matches;
}
