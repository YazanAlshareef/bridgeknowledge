import type { ReactNode } from "react";

import { Eyebrow, Heading } from "@/components/ui/heading";
import { cn } from "@/lib/cn";

/**
 * The eyebrow + heading + lead trio every homepage section opens with, so the
 * page keeps one rhythm. `id` is what the section's `aria-labelledby` points
 * at: it gives each section an accessible name, which is also how the
 * end-to-end tests find them. Always an `h2` (the hero owns the one `h1`).
 *
 * `tone="band"` is for a section on an ink band: the text takes the band
 * tokens. The heading inherits its colour, so it needs no class of its own.
 */
export function SectionHeading({
  id,
  title,
  lead,
  eyebrow,
  tone = "paper",
  className,
}: {
  id: string;
  title: string;
  lead?: ReactNode;
  eyebrow?: string;
  tone?: "paper" | "band";
  className?: string;
}) {
  const onBand = tone === "band";
  return (
    <div data-reveal className={cn("max-w-2xl", className)}>
      {eyebrow && (
        <Eyebrow tone={onBand ? "band" : "muted"} className="mb-3">
          {eyebrow}
        </Eyebrow>
      )}
      <Heading
        level={2}
        size="h1"
        id={id}
        className={onBand ? "text-band-ink" : "text-ink"}
      >
        {title}
      </Heading>
      {lead && (
        <p
          className={cn(
            "mt-4 max-w-prose text-base leading-relaxed text-pretty",
            onBand ? "text-band-muted" : "text-ink-muted",
          )}
        >
          {lead}
        </p>
      )}
    </div>
  );
}
