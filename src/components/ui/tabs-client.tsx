"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { cn } from "@/lib/cn";

export interface TabItem {
  id: string;
  label: string;
  panel: ReactNode;
}

/**
 * WAI-ARIA tabs: `tablist` / `tab` / `tabpanel`, `aria-selected`,
 * `aria-controls`, and a roving tabindex (only the selected tab is in the tab
 * order; arrows move between tabs). Selection follows focus, which is the
 * pattern's recommended default for panels that are already in the DOM.
 *
 * Arrow keys follow the reading direction: in RTL, ArrowLeft goes to the
 * NEXT tab and ArrowRight to the previous, because "next" is on the left.
 * Direction is read from the computed style of the tablist, so it needs no
 * `locale` prop and cannot disagree with `<html dir>`. Home and End jump to
 * the first and last.
 *
 * Controlled with `value` + `onValueChange`, or uncontrolled with
 * `defaultValue`. A value that matches no tab falls back to the first tab. Every panel stays in the DOM
 * (inactive ones `hidden`), so each tab's `aria-controls` always resolves.
 */
export function Tabs({
  tabs,
  label,
  value,
  onValueChange,
  defaultValue,
  className,
}: {
  tabs: readonly TabItem[];
  /** Accessible name of the tab list. */
  label: string;
  value?: string;
  onValueChange?: (value: string) => void;
  defaultValue?: string;
  className?: string;
}) {
  const base = useId();
  const [internal, setInternal] = useState(defaultValue ?? tabs[0]?.id);
  // A `value` or `defaultValue` that matches no tab (a typo, or tabs replaced
  // after mount) would leave every tab at tabindex -1, and the whole tablist
  // unreachable by keyboard. Fall back to the first tab.
  const requested = value ?? internal;
  const selected = tabs.some((tab) => tab.id === requested)
    ? requested
    : tabs[0]?.id;
  const listRef = useRef<HTMLDivElement>(null);

  const select = (id: string, focus: boolean) => {
    if (value === undefined) setInternal(id);
    onValueChange?.(id);
    if (focus) {
      // Focus after React has applied the roving tabindex.
      requestAnimationFrame(() => {
        listRef.current
          ?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(id)}"]`)
          ?.focus();
      });
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const rtl =
      listRef.current !== null &&
      getComputedStyle(listRef.current).direction === "rtl";
    const index = tabs.findIndex((tab) => tab.id === selected);
    let next: number | null = null;
    switch (event.key) {
      case "ArrowRight":
        next = index + (rtl ? -1 : 1);
        break;
      case "ArrowLeft":
        next = index + (rtl ? 1 : -1);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    // Wrap around, as the pattern allows.
    const target = tabs[(next + tabs.length) % tabs.length];
    if (target) select(target.id, true);
  };

  return (
    <div className={className}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="border-line flex [scrollbar-width:none] overflow-x-auto border-b [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const isSelected = tab.id === selected;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${base}-tab-${tab.id}`}
              data-tab-id={tab.id}
              aria-selected={isSelected}
              aria-controls={`${base}-panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => select(tab.id, false)}
              className={cn(
                "ease-standard -mb-px inline-flex h-11 shrink-0 items-center border-b-2 px-4 text-sm font-medium whitespace-nowrap transition-colors duration-120",
                isSelected
                  ? "border-accent text-ink"
                  : "text-ink-muted hover:text-ink border-transparent",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${base}-panel-${tab.id}`}
          aria-labelledby={`${base}-tab-${tab.id}`}
          hidden={tab.id !== selected}
          tabIndex={0}
          className="pt-4"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}

/**
 * Scroll-spy for AnchorTabs: marks the link of the section being read with
 * `aria-current="true"`. It renders nothing; it finds its own `<nav>` and sets
 * the attribute directly, so the links stay server-rendered and work without
 * it. Without JavaScript the links simply carry no current marker.
 *
 * The section being read is the last one whose top has passed a line just
 * below the sticky strip. At the very bottom of the page the last section is
 * current even when it is too short to reach that line (the page cannot scroll
 * further), so the final tab is reachable. Above the first section nothing is
 * current. Work is batched to one pass per frame.
 */
export function AnchorTabsSpy({ ids }: { ids: readonly string[] }) {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const nav = marker.current?.closest("nav");
    if (!nav) return;

    let frame = 0;
    let shown: string | undefined;
    const apply = () => {
      frame = 0;
      const line = nav.getBoundingClientRect().bottom + 24;
      const root = document.documentElement;
      const atBottom =
        window.scrollY + window.innerHeight >= root.scrollHeight - 2;
      let current: string | undefined;
      for (const id of ids) {
        const section = document.getElementById(id);
        if (section && section.getBoundingClientRect().top <= line)
          current = id;
      }
      if (atBottom && window.scrollY > 0) current = ids[ids.length - 1];
      for (const link of nav.querySelectorAll<HTMLAnchorElement>("a")) {
        const isCurrent =
          current !== undefined && link.getAttribute("href") === `#${current}`;
        if (isCurrent) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      }
      if (current !== shown) {
        shown = current;
        // The strip scrolls sideways when the labels do not fit. Bring the
        // current tab into it, by moving the strip only: `scrollIntoView`
        // would also scroll the page.
        const link = nav.querySelector<HTMLElement>('a[aria-current="true"]');
        const list = nav.querySelector("ul");
        // Not while the strip has keyboard focus: the browser has just scrolled
        // the focused link into view, and moving the strip again would pull it
        // back out from under the person using it.
        if (list && !link && !nav.contains(document.activeElement)) {
          // Back above the first section no tab is current. Return the strip
          // to its start, or the first tab is left cut off at the edge.
          list.scrollTo({ left: 0 });
        } else if (link && list && !nav.contains(document.activeElement)) {
          const edge = 16;
          const l = link.getBoundingClientRect();
          const u = list.getBoundingClientRect();
          if (l.left < u.left + edge) {
            list.scrollBy({ left: l.left - u.left - edge });
          } else if (l.right > u.right - edge) {
            list.scrollBy({ left: l.right - u.right + edge });
          }
        }
      }
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(apply);
    };

    apply();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [ids]);

  return <span ref={marker} hidden />;
}
