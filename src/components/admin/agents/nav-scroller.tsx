"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * The admin navigation's list: one row that scrolls sideways on a phone and
 * wraps from `sm` up. On load the current section is scrolled into view, so a
 * link late in the row is not left off-screen. Scrolling is by the page's own
 * `scroll-behavior` (none), so reduced motion needs no special case; every
 * link in the row is focusable, so a keyboard reaches the hidden ones.
 */
export function NavScroller({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    // `scrollIntoView` knows right-to-left rows; `block: "nearest"` leaves the
    // page where it is when the row is already in view.
    list.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, []);

  return (
    <ul
      ref={list}
      className={cn(
        "flex gap-1 overflow-x-auto sm:flex-wrap sm:overflow-visible",
        className,
      )}
    >
      {children}
    </ul>
  );
}
