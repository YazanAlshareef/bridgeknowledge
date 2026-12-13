import type { ElementType, HTMLAttributes } from "react";

import { cn } from "@/lib/cn";

type CardElement = "div" | "article" | "section" | "li";

/**
 * The text of a whole-card-link card that a person can select and copy.
 *
 * The stretched link covers the card, so every word on it is under the link
 * and cannot be selected (a price, a city, an application reference). Putting
 * the words one layer up (`relative z-10`) lets the pointer reach them: a click
 * or a drag on them selects, a click anywhere else on the card still follows the
 * link. `w-fit` keeps that to the words themselves instead of the full row, so
 * the part of the card that opens it stays as large as it can be. The cursor is
 * the text caret over them, and the card's link keeps its pointer.
 */
export const CARD_TEXT_CLASS =
  "relative z-10 w-fit max-w-full cursor-text select-text";

/**
 * A surface on the page: `surface` fill, a hairline, `rounded-card`, and the
 * one resting shadow (`shadow-card`, a 1px hairline of depth, D-0078).
 * Larger elevation is reserved for things that float (overlays, sheets). Give it no fixed height, so the
 * same card can grow when Arabic runs longer than English.
 *
 * `interactive` is for a card that leads somewhere: the border darkens and
 * the card lifts on hover.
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
 * stay clickable above it. Text that should stay selectable takes
 * `CARD_TEXT_CLASS` (above), for the same reason.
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
        "border-line bg-surface rounded-card shadow-card relative border",
        interactive && "hover:border-line-strong hover:shadow-overlay",
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
