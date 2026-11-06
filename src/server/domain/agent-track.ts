/**
 * The Agent Race Track (D-0063): where each agent's car is, from real state only.
 *
 * Pure. No I/O, no framework. The track is a picture of what the Control Room
 * already knows (`AiAgentSummary`); it never adds activity of its own. The one
 * way to be "driving" is a run that is actually running. Everything else is a
 * rest state: in the garage (not switched on), at the start line (connected and
 * quiet), in the pit (a person must decide), under the red flag (paused), broken
 * down (the last run failed), or past the finish flag (a success just now).
 *
 * Blockers are not mapped to cars: the blocker register names what is affected
 * in free text, with no link to an agent, so a car cannot honestly be flagged by
 * one. The red flag means "an administrator paused it".
 */

import type {
  AiAgentControlState,
  AiAgentImplementationStatus,
  AiAgentRuntimeStatus,
} from "./ai-agents";

export const TRACK_STATES = [
  "garage",
  "start",
  "driving",
  "pit",
  "red_flag",
  "broken",
  "finish",
] as const;
export type TrackState = (typeof TRACK_STATES)[number];

/** A success this recent still shows the finish flag; after it the car is back at the start. */
export const FINISH_WINDOW_MINUTES = 15;

export interface TrackInput {
  implementationStatus: AiAgentImplementationStatus;
  controlState: AiAgentControlState;
  /** From executions (`deriveRuntimeStatus`); null means nothing is attached. */
  runtimeStatus: AiAgentRuntimeStatus | null;
  lastSuccessAt: Date | null;
  pendingApprovals: number;
}

/**
 * Order matters: what needs a person comes first (pit, red flag, broken), then
 * real motion, then rest. `implemented` is code that exists but is not switched
 * on, so it stays in the garage like `planned`; only `connected` reaches the line.
 */
export function trackStateOf(input: TrackInput, now: Date): TrackState {
  const { runtimeStatus, controlState, pendingApprovals } = input;
  if (runtimeStatus === "waiting_for_approval" || pendingApprovals > 0) {
    return "pit";
  }
  if (
    runtimeStatus === "paused" ||
    controlState === "paused" ||
    controlState === "pause_requested"
  ) {
    return "red_flag";
  }
  if (runtimeStatus === "failed") return "broken";
  if (runtimeStatus === "running") return "driving";
  if (input.implementationStatus !== "connected") return "garage";
  if (
    runtimeStatus === "succeeded" &&
    input.lastSuccessAt !== null &&
    now.getTime() - input.lastSuccessAt.getTime() <=
      FINISH_WINDOW_MINUTES * 60_000
  ) {
    return "finish";
  }
  return "start";
}

/**
 * How far along its lane a resting car sits, 0 (start of the lane) to 1 (end).
 * "Driving" returns the middle: a moving car is drawn between `DRIVE_FROM` and
 * `DRIVE_TO`; a still one (reduced motion, or more than the animation limit)
 * sits here.
 */
const POSITION: Record<TrackState, number> = {
  garage: 0.04,
  start: 0.16,
  red_flag: 0.3,
  driving: 0.5,
  pit: 0.58,
  broken: 0.72,
  finish: 0.94,
};
export const DRIVE_FROM = 0.2;
export const DRIVE_TO = 0.86;

export function trackPosition(state: TrackState): number {
  return POSITION[state];
}

export function trackSummary(
  states: readonly TrackState[],
): Record<TrackState, number> {
  const out = Object.fromEntries(TRACK_STATES.map((s) => [s, 0])) as Record<
    TrackState,
    number
  >;
  for (const state of states) out[state] += 1;
  return out;
}

/** `sales-advisor` -> `SA`; a one-word key gives its first three letters. */
export function agentShortCode(key: string): string {
  const words = key.split("-").filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0]!.slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0]!)
    .join("")
    .toUpperCase();
}
