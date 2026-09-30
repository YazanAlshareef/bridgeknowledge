import type { ElementType, HTMLAttributes } from "react";

import { cn } from "@/lib/cn";

type CardElement = "div" | "article" | "section" | "li";

/**
 * A surface on the page: `surface` fill, a hairline, `rounded-card`, and NO
 * shadow. Elevation is reserved for things that float (overlays, sheets);
 * a static card is separated by its border. Give it no fixed height, so the
 * same card can grow when Arabic runs longer than English.
 *
 * `interactive` is for a card that leads somewhere: the border darkens on
 * hover.
 *
 * Whole-card link pattern: keep ONE real link (the title) and stretch its hit
 * area over the card with a pseudo-element, instead of wrapping the card in
 * an `<a>` (which would nest interactive elements and read the whole card
 * aloud as the link name):
 *
 *   <Card as="article" interactive>
 *     <h3><a href="..." className="after:absolute after:inset-0
 *       after:rounded-card">School name</a></h3>
 *     ...
 *   </Card>
 *
 * Card is `relative`, which is what anchors the `after:` layer. Any other
 * link or button inside the card needs `relative` (or `relative z-10`) to
 * stay clickable above it.
 */
export function Card({
  as,
  interactive = false,
  className,
  children,
  ...rest
}: Omit<HTMLAttributes<HTMLElement>, "className"> & {
  as?: CardElement;
  interactive?: boolean;
  className?: string;
}) {
  const Tag: ElementType<HTMLAttributes<HTMLElement>> = as ?? "div";
  return (
    <Tag
      className={cn(
        "border-line bg-surface rounded-card relative border",
        interactive &&
          "hover:border-line-strong ease-standard transition-colors duration-200",
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
