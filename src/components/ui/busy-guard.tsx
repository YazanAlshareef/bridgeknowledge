"use client";

import { useEffect } from "react";

/** What `closest` needs: the DOM's `Element`, or a stand-in in a unit test. */
interface MaybeElement {
  closest?: (selector: string) => unknown;
}

/**
 * A button, role=button or link that is busy. A `select` is left out on
 * purpose: choosing an option is not a click on a button.
 */
const BUSY =
  'button[aria-busy="true"], [role="button"][aria-busy="true"], a[aria-busy="true"]';

/** The busy control a click landed on (or inside), else null. */
export function busyControl(target: unknown): unknown {
  const element = target as MaybeElement | null;
  return typeof element?.closest === "function" ? element.closest(BUSY) : null;
}

/**
 * Ignores a click on a busy control, anywhere on the site.
 *
 * A loading `Button` used to be `pointer-events: none`, which ignored the click
 * and also threw the cursor away (the browser drew whatever was behind it). It
 * is `aria-busy` and the base rule in `globals.css` now shows `progress` over
 * it; this is what still makes the click, and the Enter or Space that a
 * keyboard turns into one, do nothing while the work is under way. One capture
 * listener on the document instead of a handler on every button, because
 * `Button` is a server component and cannot take one.
 */
export function BusyGuard() {
  useEffect(() => {
    const ignore = (event: MouseEvent) => {
      if (!busyControl(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener("click", ignore, true);
    return () => document.removeEventListener("click", ignore, true);
  }, []);
  return null;
}
