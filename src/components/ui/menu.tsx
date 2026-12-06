"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";

import { cn } from "@/lib/cn";

import { Icon } from "./icon";
import { pickAnchor, type Anchor } from "./menu-edge";

/**
 * A dropdown menu on a native `<details>`: it opens and closes with no
 * JavaScript at all. Client enhancement adds what `<details>` lacks (the same
 * three things NavMenus adds to the header): Escape closes it and returns
 * focus to the trigger, a press outside closes it, and following a link or
 * pressing an item inside closes it.
 *
 * `align` is a logical edge: `end` lines the panel up with the trigger's
 * inline-end edge (right in English, left in Arabic), `start` the opposite.
 * If the panel would run off the screen on that edge, it opens on the other
 * one, and it is never wider than the viewport minus a 1rem gutter.
 *
 * This is an "actions or links" popover, not an ARIA `role="menu"`: a real
 * menu needs arrow-key roving focus, and a disclosure of ordinary links is
 * simpler and more robust for what this product needs. Items are links or
 * buttons in the tab order.
 */
export function Menu({
  trigger,
  children,
  align = "end",
  panelClassName,
  className,
}: {
  /** The summary content: text, or text and an icon. */
  trigger: ReactNode;
  children: ReactNode;
  align?: "start" | "end";
  panelClassName?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const details = ref.current;
    if (!details) return;

    // A screen edge collision. A panel is 12rem or more and is anchored to one
    // edge of its trigger; near the opposite side of a narrow phone that puts a
    // third of it off the screen. Measure once it is open and hang it from the
    // other edge IF that one fits better (`pickAnchor`); it is measured again
    // when the window is resized while it is open, so a turned phone or a
    // narrowed window does not leave it off the screen. The panel's width does
    // not depend on the edge it hangs from, so one measurement settles it.
    // `max-w-[calc(100vw-2rem)]` on the panel is the backstop for a panel
    // wider than the screen.
    //
    // The result is `data-flipped` on the panel, set on the element itself and
    // not through React state: a state update made outside a React event is
    // rendered in a later task, after the browser has painted the panel at the
    // wrong edge for a frame, which a panel with an entrance would show.
    const place = () => {
      const panel = panelRef.current;
      if (!details.open || !panel) return;
      const trigger = details.getBoundingClientRect();
      const rtl = getComputedStyle(details).direction === "rtl";
      // `end` is the right in English and the left in Arabic.
      const preferred: Anchor = (align === "end") !== rtl ? "right" : "left";
      const chosen = pickAnchor(preferred, {
        triggerLeft: trigger.left,
        triggerRight: trigger.right,
        panelWidth: panel.getBoundingClientRect().width,
        viewportWidth: window.innerWidth,
        margin: 8,
      });
      panel.toggleAttribute("data-flipped", chosen !== preferred);
    };
    // The browser fires `toggle` as a queued task AFTER it has changed `open`,
    // so the first frame of an open menu can be painted before that listener
    // runs. A MutationObserver on `open` runs as a microtask, before any paint.
    const observer = new MutationObserver(place);
    observer.observe(details, { attributes: true, attributeFilter: ["open"] });

    const close = (refocus: boolean) => {
      if (!details.open) return;
      details.open = false;
      if (refocus) details.querySelector("summary")?.focus();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!details.contains(event.target as Node)) close(false);
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      // Any link, or a button inside the panel (not the summary itself).
      if (target.closest("summary")) return;
      if (target.closest("a, button")) close(false);
    };
    // Tabbing out of the panel leaves it open over the page otherwise.
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && !details.contains(next)) close(false);
    };

    window.addEventListener("resize", place);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    details.addEventListener("click", onClick);
    details.addEventListener("focusout", onFocusOut);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      details.removeEventListener("click", onClick);
      details.removeEventListener("focusout", onFocusOut);
    };
  }, [align]);

  return (
    <details ref={ref} className={cn("group relative inline-block", className)}>
      <summary className="text-ink hover:bg-surface-sunken rounded-control group-open:bg-surface-sunken inline-flex min-h-11 list-none items-center gap-2 px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {trigger}
        <Icon
          name="chevron-down"
          size={16}
          className="ease-standard transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div
        ref={panelRef}
        data-surface
        className={cn(
          "bk-menu-panel border-line bg-surface rounded-card shadow-overlay absolute z-30 mt-2 max-w-[calc(100vw-2rem)] min-w-48 border p-1",
          // `data-flipped` (set by the effect above) hangs it from the other edge.
          align === "end"
            ? "end-0 data-flipped:start-0 data-flipped:end-auto"
            : "start-0 data-flipped:start-auto data-flipped:end-0",
          panelClassName,
        )}
      >
        {children}
      </div>
    </details>
  );
}

/** The shape of a row in a Menu panel, without a text colour. */
const MENU_ITEM_SHAPE =
  "hover:bg-surface-sunken rounded-control flex min-h-11 w-full items-center gap-2 px-3 text-start text-sm";

/** The look of a row in a Menu panel; also worn by the sign-out button. */
export const MENU_ITEM_CLASS = `text-ink ${MENU_ITEM_SHAPE}`;

/**
 * A link inside a Menu.
 *
 * `tone="accent"` is for the closing "see everything" row. It is a prop, not
 * a `className` override, because `cn` does not resolve two conflicting
 * utilities: `text-accent` next to a base `text-ink` is decided by
 * stylesheet order, and ink won.
 */
export function MenuLink({
  href,
  className,
  tone = "default",
  children,
  ...rest
}: Omit<ComponentPropsWithoutRef<typeof Link>, "href"> & {
  href: string;
  tone?: "default" | "accent";
}) {
  return (
    <Link
      href={href}
      className={cn(
        tone === "accent" ? "text-accent font-medium" : "text-ink",
        MENU_ITEM_SHAPE,
        className,
      )}
      {...rest}
    >
      {children}
    </Link>
  );
}

/** A button inside a Menu. Pressing it closes the menu. */
export function MenuButton({
  className,
  children,
  type = "button",
  ...rest
}: ComponentPropsWithoutRef<"button">) {
  return (
    <button type={type} className={cn(MENU_ITEM_CLASS, className)} {...rest}>
      {children}
    </button>
  );
}
