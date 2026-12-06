"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from "react";

import { Icon } from "./icon";
import { setInertBesides } from "./inert-siblings";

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
 * - so does any change of address, and a press outside the panel: the brand
 *   and the Saved heart sit in the header, above the open panel, and Safari
 *   does not focus a link on tap, so no `focusout` would tell the panel that
 *   the visitor has moved on;
 * - tabbing out of the panel closes it, so focus cannot wander onto the page
 *   hidden behind;
 * - the page behind does not scroll while it is open, and is `inert` (the
 *   header's siblings: a screen reader that swipes or browses by landmark
 *   cannot reach <main> or the footer under the panel);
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
  // Closing because the address changed: the state lives in the DOM (a
  // native `<details>`), and closing it fires `toggle`, which lifts the lock.
  const closeOnNavigate = useCallback(() => {
    if (ref.current?.open) ref.current.open = false;
  }, []);

  useEffect(() => {
    const details = ref.current;
    if (!details) return;
    const root = document.documentElement;
    const desktop = window.matchMedia(DESKTOP);

    const header = details.closest("header");
    const sync = () => {
      root.style.overflow = details.open ? "hidden" : "";
      if (header?.parentElement) {
        setInertBesides(
          header,
          Array.from(header.parentElement.children),
          details.open,
        );
      }
    };

    const close = (refocus: boolean) => {
      if (!details.open) return;
      details.open = false;
      // The browser fires `toggle` as a QUEUED task after `open` changes, so
      // relying on it alone leaves the scroll lock on for a moment after the
      // panel is gone. Lift it now; the later `toggle` is then a no-op.
      sync();
      if (refocus) details.querySelector("summary")?.focus();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("summary")) return;
      if (target.closest("a, button")) close(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!details.contains(event.target as Node)) close(false);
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
    document.addEventListener("pointerdown", onPointerDown);
    desktop.addEventListener("change", onBreakpoint);
    // A menu opened before this ran (a slow hydration) fired its `toggle`
    // before the listener existed: apply the lock it should have.
    sync();
    return () => {
      details.removeEventListener("toggle", sync);
      details.removeEventListener("click", onClick);
      details.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      desktop.removeEventListener("change", onBreakpoint);
      root.style.overflow = "";
      if (header?.parentElement) {
        setInertBesides(
          header,
          Array.from(header.parentElement.children),
          false,
        );
      }
    };
  }, []);

  return (
    <details ref={ref} className="group lg:hidden">
      <Suspense fallback={null}>
        <NavigationWatcher onNavigate={closeOnNavigate} />
      </Suspense>
      <summary
        aria-label={label}
        className="text-ink hover:bg-surface-sunken rounded-control group-open:bg-surface-sunken relative inline-flex size-11 list-none items-center justify-center [&::-webkit-details-marker]:hidden"
      >
        {/* The two icons sit on top of each other and trade places by opacity
            and a quarter turn (120 ms), not by `display`, so the swap is not a
            cut. Both are decorative, so a screen reader hears neither. */}
        <span className="relative inline-flex size-5">
          <Icon
            name="menu"
            className="ease-standard absolute inset-0 transition-[opacity,rotate] duration-120 group-open:rotate-90 group-open:opacity-0 motion-reduce:transition-none"
          />
          <Icon
            name="x"
            className="ease-standard absolute inset-0 -rotate-90 opacity-0 transition-[opacity,rotate] duration-120 group-open:rotate-0 group-open:opacity-100 motion-reduce:transition-none"
          />
        </span>
        {indicator && (
          <span
            aria-hidden="true"
            className="bg-accent ring-paper absolute end-2 top-2 size-2.5 rounded-full ring-2 group-open:hidden"
          />
        )}
      </summary>
      <div className="bk-nav-panel bg-paper border-line fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto overscroll-contain border-t">
        {children}
      </div>
    </details>
  );
}

/**
 * Calls `onNavigate` when the address changes (a link, `router.push` after
 * sign-out, Back or Forward), never on the first render. Its own component so
 * that `useSearchParams`, which needs a Suspense boundary, has one of its own
 * and cannot hold up the header.
 */
function NavigationWatcher({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const key = `${pathname}?${search}`;
  const previous = useRef(key);

  useEffect(() => {
    if (previous.current === key) return;
    previous.current = key;
    onNavigate();
  }, [key, onNavigate]);

  return null;
}
