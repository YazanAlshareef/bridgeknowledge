import { DRIVE_FROM, DRIVE_TO } from "@/server/domain/agent-track";

/**
 * Motion for the Agent Race Track (D-0063).
 *
 * The cars that are really driving move by a script frame that sets only
 * `translate` and `opacity` (D-0034: nothing else animates). Pure, so the
 * limits are tested: at most five cars move at once, and a frame never leaves
 * the lane.
 */

/** No more than this many cars animate at once, however many are driving. */
export const MAX_ANIMATED = 5;

/** One lap of the lane takes this many milliseconds (about seven seconds). */
const LAP = 7000;
/** Each car starts a different distance into its lap so they do not move together. */
const STAGGER = 1170;
/** The first and last part of a lap fade the car, so wrapping to the start is not a jump. */
const FADE = 0.08;

export interface DriveFrame {
  /** Position along the lane, `DRIVE_FROM` to `DRIVE_TO` (a fraction of the lane). */
  progress: number;
  /** 0 to 1. */
  opacity: number;
}

export function driveFrame(now: number, index: number): DriveFrame {
  const phase = ((((now + index * STAGGER) % LAP) + LAP) % LAP) / LAP;
  return {
    progress: DRIVE_FROM + phase * (DRIVE_TO - DRIVE_FROM),
    opacity: Math.max(0, Math.min(1, phase / FADE, (1 - phase) / FADE)),
  };
}

/** The keys of the cars that may animate: the first `max` that are driving. */
export function animatedKeys(
  cars: readonly { key: string; state: string }[],
  max: number = MAX_ANIMATED,
): string[] {
  return cars
    .filter((car) => car.state === "driving")
    .slice(0, max)
    .map((car) => car.key);
}

/** The lane position of the start line and of the finish, as fractions of the lane. */
const RAIL_FROM = 0.16;
const RAIL_TO = 0.94;

/**
 * A lane position as a fraction of the rail (0 at the start line, 1 at the
 * finish). The rail is the stretch of lane between the garage and the finish
 * zone, and the car is moved by that fraction of the rail's own width, so the
 * position needs no measuring and works the same in either direction.
 */
export function railFraction(position: number): number {
  return Math.max(
    0,
    Math.min(1, (position - RAIL_FROM) / (RAIL_TO - RAIL_FROM)),
  );
}
