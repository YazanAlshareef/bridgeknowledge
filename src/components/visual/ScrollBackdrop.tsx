"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { linkBackdrop } from "./scroll-backdrop";

/**
 * A stack of photographs behind a band that crossfades as the visitor scrolls
 * down it (D-0078). It renders the server's markup (every photograph, the first
 * one showing) and, in the browser, sets `data-active` on its own element as
 * the band moves through the viewport; the crossfade is CSS opacity
 * (`.bk-backdrop` in globals.css). With no script, or under reduced motion,
 * `data-active` is never set and the first photograph simply stays.
 *
 * Put it inside a `relative isolate` section. It is decorative and hidden from
 * assistive technology; the band's text carries the meaning.
 */
export function ScrollBackdrop({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = ref.current;
    const section = target?.parentElement;
    if (!target || !section) return;
    return linkBackdrop(section, target, count);
  }, [count]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="bk-backdrop pointer-events-none absolute inset-0 -z-10"
    >
      {children}
    </div>
  );
}
