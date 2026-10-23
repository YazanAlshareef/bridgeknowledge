"use client";

import { useRouter } from "next/navigation";
import {
  startTransition,
  useLayoutEffect,
  type MouseEvent,
  type ReactNode,
} from "react";

import { stripLocale } from "@/lib/locale-path";
import {
  canViewTransition,
  isPlainLeftClick,
  runViewTransition,
  settleViewTransition,
} from "@/lib/view-transition";

/** The element the results cross-fade on. One per page; see `page.tsx`. */
export const RESULTS_SCOPE_ATTRIBUTE = "data-vt-scope";
export const RESULTS_TRANSITION_NAME = "bk-results";
export const RESULTS_ROOT_CLASS = "bk-vt-results";

/**
 * Run a navigation to a changed search inside a view transition, so the
 * count, the chips and the list cross-fade instead of jumping. `push` does the
 * navigation. Where view transitions are unavailable (or the visitor prefers
 * reduced motion, or there is no results region), `push` just runs.
 */
export function navigateResults(href: string, push: () => void) {
  const scope = document.querySelector<HTMLElement>(
    `[${RESULTS_SCOPE_ATTRIBUTE}="results"]`,
  );
  runViewTransition(push, {
    href,
    // The rest of the page stays still (globals.css); only the results fade.
    rootClass: RESULTS_ROOT_CLASS,
    targets: scope
      ? [{ element: scope, name: RESULTS_TRANSITION_NAME }]
      : undefined,
  });
}

/**
 * Tells a running transition that the results for `signature` are on the page.
 * Renders nothing. A layout effect, so it fires after the DOM has the new
 * results and before the browser takes its "after" picture.
 */
export function ResultsSettle({ signature }: { signature: string }) {
  useLayoutEffect(() => {
    settleViewTransition();
  }, [signature]);
  return null;
}

/**
 * Makes the links inside it (the active-filter chips, "Clear all") change the
 * search with a transition. They stay real links: with no JavaScript, with a
 * modified click (new tab) or where view transitions are unsupported, the
 * browser or Next's own link handling does what it always did.
 */
export function ResultsLinks({ children }: { children: ReactNode }) {
  const router = useRouter();

  function onClickCapture(event: MouseEvent<HTMLElement>) {
    if (!isPlainLeftClick(event.nativeEvent) || !canViewTransition()) return;
    const anchor =
      event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!anchor || !event.currentTarget.contains(anchor)) return;
    const url = new URL(anchor.getAttribute("href") ?? "", location.href);
    if (
      url.origin !== location.origin ||
      stripLocale(url.pathname) !== "/schools"
    )
      return;

    const href = url.pathname + url.search;
    // Next's Link ignores a click that has already been handled.
    event.preventDefault();
    navigateResults(href, () => startTransition(() => router.push(href)));
  }

  return (
    <div className="contents" onClickCapture={onClickCapture}>
      {children}
    </div>
  );
}
