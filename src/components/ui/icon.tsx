/**
 * Icon — the product's one icon component.
 *
 * Paths are traced from Lucide (https://lucide.dev, ISC licence; some icons
 * derive from Feather, MIT). The licence texts are in THIRD_PARTY_NOTICES.md.
 * There is no icon dependency and no emoji-as-icon: the shapes live in
 * icon-paths.ts and are drawn with `currentColor`, so an icon takes the text
 * colour of whatever it sits in, in both themes.
 *
 * Decorative by default (`aria-hidden`). An icon that carries meaning on its
 * own, with no text beside it, takes a `label`. Prefer putting the label on
 * the button or link that contains the icon (see IconButton).
 *
 * Server-safe: no hooks, no state, no "use client".
 */
import { cn } from "@/lib/cn";

import { ICON_PATHS, type IconName } from "./icon-paths";

export type { IconName };

/**
 * The only icons that mirror in right-to-left. An arrow or chevron that
 * points "forward" must point the other way in Arabic; a clock, a magnifier
 * or a tick must not move. Flipping the whole set is the other failure mode.
 */
export const DIRECTIONAL: ReadonlySet<IconName> = new Set<IconName>([
  "chevron-left",
  "chevron-right",
  "arrow-left",
  "arrow-right",
]);

export function Icon({
  name,
  size = 20,
  className,
  label,
}: {
  name: IconName;
  /** Rendered width and height in px. */
  size?: number;
  className?: string;
  /** Accessible name. Omit for a decorative icon. */
  label?: string;
}) {
  const a11y = label
    ? ({ role: "img", "aria-label": label } as const)
    : ({ "aria-hidden": true, focusable: "false" } as const);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        "shrink-0",
        // `bk-mirror` (globals.css) flips by the element's OWN direction, so
        // a chevron in a `dir="ltr"` island on an Arabic page stays put.
        DIRECTIONAL.has(name) && "bk-mirror",
        className,
      )}
      {...a11y}
    >
      {ICON_PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
