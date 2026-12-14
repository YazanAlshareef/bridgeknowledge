"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { magnetAllowed, magnetOffset } from "./magnet";

/**
 * Wraps the hero's one primary button and nudges it up to 4px toward a mouse
 * pointer (D-0080).
 *
 * The wrapper never moves and the button is not touched except through two CSS
 * properties on the wrapper (`--bk-mx`, `--bk-my`), which `.bk-magnet` turns
 * into `translate` on the button's own box. Nothing is attached unless the
 * browser reports a hover-capable, fine pointer and no reduced-motion
 * preference, so touch, pen, keyboard and reduced-motion visitors get the
 * plain button. Keyboard focus, the click and the accessible name are the
 * button's own: this component renders no text and handles no click or key.
 * Without script the wrapper is a plain block around the button.
 *
 * The offset is physical (x is the screen's x) on purpose: it follows the
 * pointer, not the reading direction.
 */
export function MagneticSlot({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const slot = ref.current;
    if (!slot || typeof window.matchMedia !== "function") return;

    const reset = () => {
      slot.style.removeProperty("--bk-mx");
      slot.style.removeProperty("--bk-my");
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !magnetAllowed(window.matchMedia)) {
        reset();
        return;
      }
      const rect = slot.getBoundingClientRect();
      const { x, y } = magnetOffset(rect, {
        x: event.clientX,
        y: event.clientY,
      });
      slot.style.setProperty("--bk-mx", `${x}px`);
      slot.style.setProperty("--bk-my", `${y}px`);
    };

    slot.addEventListener("pointermove", onMove, { passive: true });
    slot.addEventListener("pointerleave", reset);
    slot.addEventListener("pointercancel", reset);
    return () => {
      slot.removeEventListener("pointermove", onMove);
      slot.removeEventListener("pointerleave", reset);
      slot.removeEventListener("pointercancel", reset);
      reset();
    };
  }, []);

  return (
    <div ref={ref} className={`bk-magnet ${className ?? ""}`.trim()}>
      {children}
    </div>
  );
}
