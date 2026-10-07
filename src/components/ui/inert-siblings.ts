/**
 * Put the page behind a full-screen menu out of reach.
 *
 * While the phone menu is open it covers the page, but a screen reader that
 * swipes or browses by landmark can still reach `<main>` and the footer behind
 * it (closing on `focusout` only covers Tab). `inert` removes a subtree from
 * the tab order and the accessibility tree at once. It is set by script, while
 * the menu is open, and never by the server, so the menu stays a plain
 * `<details>` without JavaScript.
 *
 * Only what this function set is cleared by it: an element that was inert
 * before the menu opened (a modal's doing) is left inert afterwards. The toast
 * region, its announcer and the framework's route announcer are never made
 * inert, so a message or a new page's title is still spoken.
 */
interface Inertable {
  /** A DOM element's tag name, lower case. Absent on a stand-in. */
  localName?: string;
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

/** What marks an element this function made inert. */
export const MENU_INERT = "data-bk-menu-inert";

const KEEP = ["data-toast-region", "data-toast-announcer"];
/** Next's own live region for route changes: it speaks the new page's title. */
const ROUTE_ANNOUNCER = "next-route-announcer";

export function setInertBesides(
  keep: Inertable,
  siblings: Iterable<Inertable>,
  on: boolean,
): void {
  for (const element of siblings) {
    if (element === keep) continue;
    if (on) {
      if (KEEP.some((name) => element.hasAttribute(name))) continue;
      if (element.localName === ROUTE_ANNOUNCER) continue;
      if (element.hasAttribute("inert")) continue;
      element.setAttribute("inert", "");
      element.setAttribute(MENU_INERT, "");
    } else if (element.hasAttribute(MENU_INERT)) {
      element.removeAttribute("inert");
      element.removeAttribute(MENU_INERT);
    }
  }
}
