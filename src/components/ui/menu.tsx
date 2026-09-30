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

/**
 * A dropdown menu on a native `<details>`: it opens and closes with no
 * JavaScript at all. Client enhancement adds what `<details>` lacks (the same
 * three things NavMenus adds to the header): Escape closes it and returns
 * focus to the trigger, a press outside closes it, and following a link or
 * pressing an item inside closes it.
 *
 * `align` is a logical edge: `end` lines the panel up with the trigger's
 * inline-end edge (right in English, left in Arabic), `start` the opposite.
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

  useEffect(() => {
    const details = ref.current;
    if (!details) return;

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

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    details.addEventListener("click", onClick);
    details.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      details.removeEventListener("click", onClick);
      details.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  return (
    <details ref={ref} className={cn("group relative inline-block", className)}>
      <summary className="text-ink hover:bg-surface-sunken rounded-control ease-standard group-open:bg-surface-sunken inline-flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium transition-colors duration-120 [&::-webkit-details-marker]:hidden">
        {trigger}
        <Icon
          name="chevron-down"
          size={16}
          className="ease-standard transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div
        className={cn(
          "border-line bg-surface rounded-card shadow-overlay absolute z-30 mt-2 min-w-48 border p-1",
          align === "end" ? "end-0" : "start-0",
          panelClassName,
        )}
      >
        {children}
      </div>
    </details>
  );
}

const ITEM_CLASS =
  "text-ink hover:bg-surface-sunken rounded-control ease-standard flex min-h-11 w-full items-center gap-2 px-3 text-start text-sm transition-colors duration-120";

/** A link inside a Menu. */
export function MenuLink({
  href,
  className,
  children,
  ...rest
}: Omit<ComponentPropsWithoutRef<typeof Link>, "href"> & { href: string }) {
  return (
    <Link href={href} className={cn(ITEM_CLASS, className)} {...rest}>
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
    <button type={type} className={cn(ITEM_CLASS, className)} {...rest}>
      {children}
    </button>
  );
}
