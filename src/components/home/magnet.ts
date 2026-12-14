/**
 * The pointer-only magnetic offset on the hero's primary button (D-0080).
 *
 * `magnetOffset` is pure: given the button's box and the pointer, it returns
 * how far to nudge the button TOWARD the pointer, at most `max` pixels on each
 * axis. Moving toward the pointer means the pointer is always still over the
 * button, so a click can never land in a gap the nudge opened.
 */

export const MAGNET_MAX_PX = 4;

/** Only a precise pointer that can hover, and only when motion is welcome. */
export const MAGNET_QUERIES = [
  "(hover: hover)",
  "(pointer: fine)",
  "(prefers-reduced-motion: no-preference)",
] as const;

export function magnetOffset(
  box: { left: number; top: number; width: number; height: number },
  pointer: { x: number; y: number },
  max: number = MAGNET_MAX_PX,
): { x: number; y: number } {
  if (box.width <= 0 || box.height <= 0) return { x: 0, y: 0 };
  const unit = (offset: number, size: number) =>
    Math.max(-1, Math.min(1, offset / (size / 2)));
  const x = unit(pointer.x - (box.left + box.width / 2), box.width);
  const y = unit(pointer.y - (box.top + box.height / 2), box.height);
  return { x: Math.round(x * max * 10) / 10, y: Math.round(y * max * 10) / 10 };
}

export function magnetAllowed(
  match: (query: string) => { matches: boolean },
): boolean {
  return MAGNET_QUERIES.every((query) => match(query).matches);
}
