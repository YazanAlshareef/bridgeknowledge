import { createElement, type ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * Two things that look alike and are not: the heading LEVEL (h1 to h4) is
 * document structure, for screen readers and outline navigation; the SIZE is
 * how loud it looks. They are separate props so a page can keep its heading
 * order correct (never skip from h2 to h4) while a card title looks like an
 * h3 or a section title looks like a display headline.
 *
 * Arabic joins its letters, and tracking (letter-spacing) pulls them apart.
 * The type scale carries negative tracking for large sizes and positive for
 * the eyebrow; `rtl:tracking-normal` turns both off in Arabic. Colour is
 * inherited on purpose, so a heading on an ink band takes `text-band-ink`
 * from the band rather than fighting it.
 */
export type HeadingLevel = 1 | 2 | 3 | 4;
export type HeadingSize = "display" | "h1" | "h2" | "h3";

const SIZE_CLASSES: Record<HeadingSize, string> = {
  display: "text-display font-semibold",
  h1: "text-h1 font-semibold",
  h2: "text-h2 font-semibold",
  h3: "text-h3 font-semibold",
};

/** Default look for a level when `size` is not given. */
const DEFAULT_SIZE: Record<HeadingLevel, HeadingSize> = {
  1: "h1",
  2: "h2",
  3: "h3",
  4: "h3",
};

export function Heading({
  level,
  size,
  className,
  children,
  id,
}: {
  level: HeadingLevel;
  size?: HeadingSize;
  className?: string;
  children: ReactNode;
  id?: string;
}) {
  return createElement(
    `h${level}`,
    {
      id,
      className: cn(
        "text-balance rtl:tracking-normal",
        SIZE_CLASSES[size ?? DEFAULT_SIZE[level]],
        className,
      ),
    },
    children,
  );
}

const EYEBROW_TONES = {
  muted: "text-ink-muted",
  accent: "text-accent",
  band: "text-band-muted",
} as const;

/**
 * The small label above a heading, in sentence case (D-0078). It was
 * uppercase and tracked, and repeated on every section it read as a template;
 * set like ordinary text it reads as a caption, and Arabic needs no special case.
 */
export function Eyebrow({
  children,
  tone = "muted",
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof EYEBROW_TONES;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "text-eyebrow font-semibold",
        EYEBROW_TONES[tone],
        className,
      )}
    >
      {children}
    </p>
  );
}
