/**
 * Which edge of its trigger a Menu panel hangs from.
 *
 * Physical, not logical: the panel is anchored by its `left` edge to the
 * trigger's left edge, or by its `right` edge to the trigger's right edge. The
 * caller turns `start` and `end` into these with the element's direction.
 *
 * Pure, so the rule is tested without a browser. The earlier rule flipped
 * whenever the panel overflowed on the edge it was asked for, without asking
 * whether the other edge fitted: on a narrow screen it swapped to an edge that
 * overflowed as well, and back again on every open.
 */
export type Anchor = "left" | "right";

export interface EdgeInput {
  /** The trigger's box, in viewport pixels. */
  triggerLeft: number;
  triggerRight: number;
  /** The panel's width, which does not depend on the edge it hangs from. */
  panelWidth: number;
  viewportWidth: number;
  /** The gap kept to the screen's edge. */
  margin: number;
}

/** How far the panel would run past the screen's edges, in pixels. */
export function overflow(anchor: Anchor, input: EdgeInput): number {
  const left =
    anchor === "left"
      ? input.triggerLeft
      : input.triggerRight - input.panelWidth;
  const right = left + input.panelWidth;
  return (
    Math.max(0, input.margin - left) +
    Math.max(0, right - (input.viewportWidth - input.margin))
  );
}

/**
 * The preferred edge when the panel fits there; otherwise the other one when
 * it fits there or overflows less. A tie keeps the preferred edge.
 */
export function pickAnchor(preferred: Anchor, input: EdgeInput): Anchor {
  const other: Anchor = preferred === "left" ? "right" : "left";
  const here = overflow(preferred, input);
  if (here === 0) return preferred;
  return overflow(other, input) < here ? other : preferred;
}
