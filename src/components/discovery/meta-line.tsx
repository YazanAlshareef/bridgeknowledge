import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * A row of metadata separated by middots — "London · United Kingdom · Est. 1998".
 *
 * Shared by the cards, the detail header and the course rows so that a school
 * with no founding year, or a course with no age range, silently drops the
 * segment instead of rendering a dangling separator or the word "null".
 *
 * The separators are `aria-hidden`: a screen reader announcing "London middot
 * United Kingdom middot established 1998" is worse than a pause, and the
 * segments are already separate elements.
 */
export function MetaLine({
  items,
  tone = "default",
  className,
}: {
  items: Array<ReactNode | null | undefined | false>;
  /** `band` is for a line on an ink band. */
  tone?: "default" | "band";
  className?: string;
}) {
  const shown = items.filter((item): item is ReactNode => Boolean(item));
  if (shown.length === 0) return null;

  // A wrapping flex row, not inline spans: JSX emits no whitespace between
  // the segments, so as inline text "London·Oxford·Brighton" was one
  // unbreakable word that ran off a phone screen. Each segment is now its
  // own break point, and still wraps internally if it is long.
  return (
    <p
      className={cn(
        "flex flex-wrap text-sm",
        tone === "band" ? "text-band-muted" : "text-ink-muted",
        className,
      )}
    >
      {shown.map((item, index) => (
        // The list is derived from fixed fields in a fixed order, so the index
        // is stable; there is no id to key on.
        <span key={index} className="min-w-0">
          {index > 0 && (
            <span aria-hidden="true" className="px-2 opacity-50">
              ·
            </span>
          )}
          {item}
        </span>
      ))}
    </p>
  );
}

/**
 * The school's own accreditation claims, rendered as plain text.
 *
 * Never styled as a badge, a tick or a "verified" chip. docs/DATABASE.md is
 * explicit that these are claims the school makes about itself, and a badge is
 * a visual assertion that the platform checked them. It has not.
 */
export function AccreditationLine({
  accreditations,
  className,
}: {
  accreditations: string[];
  className?: string;
}) {
  if (accreditations.length === 0) return null;

  return (
    <ul
      className={cn(
        "text-ink flex flex-wrap gap-x-2 gap-y-1 text-sm",
        className,
      )}
    >
      {accreditations.map((accreditation, index) => (
        <li key={accreditation} className="flex items-center">
          {index > 0 && (
            <span aria-hidden="true" className="text-ink-muted pe-2 opacity-50">
              ·
            </span>
          )}
          {accreditation}
        </li>
      ))}
    </ul>
  );
}
