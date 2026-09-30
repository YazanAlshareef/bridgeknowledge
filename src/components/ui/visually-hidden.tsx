import type { ReactNode } from "react";

/**
 * Text for assistive technology only. Use it to give an icon-only control or
 * a visual cue (a state, an "opens in a new tab" note) a spoken equivalent.
 */
export function VisuallyHidden({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
