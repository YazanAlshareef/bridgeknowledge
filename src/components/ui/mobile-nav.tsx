"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { Icon } from "./icon";

/** Matches Tailwind's `lg`, above which the desktop navigation takes over. */
const DESKTOP = "(min-width: 64rem)";

/**
 * The phone and tablet menu: a native `<details>`, so it opens and closes with
 * no JavaScript at all. The panel is fixed under the 64px header and fills
 * the rest of the screen; its rows are drawn by the caller and rendered on the
 * server.
 *
 * Once JavaScript is available this adds what `<details>` lacks:
 *
 * - Escape closes it and returns focus to the button;
 * - following a link, or pressing a button in the panel, closes it (a
 *   client-side navigation keeps the header mounted and would leave the panel
 *   covering the new page);
 * - tabbing out of the panel closes it, so focus cannot wander onto the page
 *   hidden behind;
 * - the page behind does not scroll while it is open;
 * - it closes if the window is widened to the desktop layout, where the
 *   panel would otherwise leave the scroll lock behind.
 *
 * The header must not carry `backdrop-filter` (or `transform`, `filter`): any
 * of them makes the header the containing block for this `position: fixed`
 * panel and collapses it to 64px. The header draws its blur on a separate
 * layer for exactly that reason.
 */
export function MobileNav({
  label,
  indicator = false,
  children,
}: {
  /** The button's accessible name. */
  label: string;
  /** A dot on the button, for something waiting inside (unread messages). */
  indicator?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const details = ref.current;
    if (!details) return;
    const root = document.documentElement;
    const desktop = window.matchMedia(DESKTOP);

    const close = (refocus: boolean) => {
      if (!details.open) return;
      details.open = false;
      if (refocus) details.querySelector("summary")?.focus();
    };

    const sync = () => {
      root.style.overflow = details.open ? "hidden" : "";
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("summary")) return;
      if (target.closest("a, button")) close(false);
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && !details.contains(next)) close(false);
    };
    const onBreakpoint = () => {
      if (desktop.matches) close(false);
    };

    details.addEventListener("toggle", sync);
    details.addEventListener("click", onClick);
    details.addEventListener("focusout", onFocusOut);
    document.addEventListener("keydown", onKeyDown);
    desktop.addEventListener("change", onBreakpoint);
    return () => {
      details.removeEventListener("toggle", sync);
      details.removeEventListener("click", onClick);
      details.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onBreakpoint);
      root.style.overflow = "";
    };
  }, []);

  return (
    <details ref={ref} className="group lg:hidden">
      <summary
        aria-label={label}
        className="text-ink hover:bg-surface-sunken rounded-control ease-standard group-open:bg-surface-sunken relative inline-flex size-11 cursor-pointer list-none items-center justify-center transition-colors duration-120 [&::-webkit-details-marker]:hidden"
      >
        <Icon name="menu" className="group-open:hidden" />
        <Icon name="x" className="hidden group-open:block" />
        {indicator && (
          <span
            aria-hidden="true"
            className="bg-accent ring-paper absolute end-2 top-2 size-2.5 rounded-full ring-2 group-open:hidden"
          />
        )}
      </summary>
      <div className="bg-paper border-line fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto overscroll-contain border-t">
        {children}
      </div>
    </details>
  );
}
