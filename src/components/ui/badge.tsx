import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

/**
 * Text is always `text-ink` on a subtle tint: those pairs are measured in
 * tests/unit/design-tokens-contrast.test.ts, in both themes. The tone shows
 * as a small dot in the status colour, so the badge does not depend on hue
 * alone to be understood; its words carry the meaning.
 */
const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-surface-sunken",
  accent: "bg-accent-subtle before:bg-accent",
  success: "bg-success-subtle before:bg-success",
  warning: "bg-warning-subtle before:bg-warning",
  danger: "bg-danger-subtle before:bg-danger",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "text-ink inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        tone !== "neutral" &&
          "before:size-1.5 before:shrink-0 before:rounded-full",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
