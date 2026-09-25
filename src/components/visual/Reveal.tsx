"use client";

import { useEffect, useRef, type ReactNode } from "react";

export interface RevealProps {
  children: ReactNode;
  /** Seconds of delay, for staggering siblings. Keep small — 0.24 is a lot. */
  delay?: number;
  className?: string;
}

/**
 * Reveals its children as they scroll into view.
 *
 * The animation itself is CSS (`.bk-reveal` / `.bk-reveal-in` in globals.css),
 * so it costs no JavaScript to run and cannot block paint — this component
 * only decides WHEN to add the class.
 *
 * Three things here are correctness rather than polish:
 *
 * 1. **JavaScript applies the hidden state, CSS never does on its own.** The
 *    server-rendered markup has no `bk-reveal` class, so the content is
 *    visible by default and only becomes hideable once this component is
 *    running and has confirmed it can observe. If the bundle never arrives,
 *    if `IntersectionObserver` is missing, or if the page is being printed or
 *    captured, nothing is ever hidden.
 *
 *    Hiding in CSS and revealing in JS is the obvious way round and it is
 *    wrong: it makes every scroll-revealed section invisible to anyone whose
 *    JavaScript failed. A screenshot of this page caught exactly that — nine
 *    journey steps rendered as blank space.
 *
 * 2. **A reduced-motion visitor is never hidden either**, because the CSS
 *    rules live inside `prefers-reduced-motion: no-preference`.
 *
 * 3. **The observer disconnects after the first reveal.** Re-animating on
 *    every scroll past is the thing that makes a page feel restless.
 */
export function Reveal({ children, delay = 0, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    // Older browsers without IntersectionObserver simply keep the content,
    // never having had the hidden class applied.
    if (typeof IntersectionObserver === "undefined") return;

    // Only now is it safe to hide: an observer exists to bring it back.
    element.classList.add("bk-reveal");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("bk-reveal-in");
          observer.disconnect();
        }
      },
      // A small negative bottom margin means the reveal fires once the element
      // is properly on screen, not the instant its first pixel appears.
      { rootMargin: "0px 0px -8% 0px", threshold: 0.01 },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      // No `bk-reveal` here: see point 1 above. The effect adds it.
      className={className}
      style={delay ? { transitionDelay: `${delay}s` } : undefined}
    >
      {children}
    </div>
  );
}
