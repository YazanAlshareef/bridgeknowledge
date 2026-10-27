import { describe, expect, it } from "vitest";

import {
  FINISH_WINDOW_MINUTES,
  TRACK_STATES,
  agentShortCode,
  trackPosition,
  trackStateOf,
  trackSummary,
  type TrackInput,
} from "@/server/domain/agent-track";

const NOW = new Date("2026-10-27T12:00:00.000Z");
const minutesAgo = (n: number) => new Date(NOW.getTime() - n * 60_000);

const input = (over: Partial<TrackInput> = {}): TrackInput => ({
  implementationStatus: "connected",
  controlState: "active",
  runtimeStatus: "idle",
  lastSuccessAt: null,
  pendingApprovals: 0,
  ...over,
});

describe("trackStateOf: where an agent's car is, from real state only", () => {
  it("keeps every agent in the garage when none is connected (agents off)", () => {
    for (const implementationStatus of [
      "planned",
      "in_development",
      "implemented",
      "disabled",
    ] as const) {
      expect(
        trackStateOf(input({ implementationStatus, runtimeStatus: null }), NOW),
      ).toBe("garage");
    }
  });

  it("an implemented agent that has not attached is in the garage, even though it could be idle", () => {
    // `implemented` is code that exists but is not switched on: never "at the start line".
    expect(
      trackStateOf(
        input({ implementationStatus: "implemented", runtimeStatus: "idle" }),
        NOW,
      ),
    ).toBe("garage");
  });

  it("a connected, active agent with no work waits at the start line", () => {
    expect(trackStateOf(input(), NOW)).toBe("start");
  });

  it("a running execution is driving", () => {
    expect(trackStateOf(input({ runtimeStatus: "running" }), NOW)).toBe(
      "driving",
    );
  });

  it("waiting for approval is a pit stop", () => {
    expect(
      trackStateOf(input({ runtimeStatus: "waiting_for_approval" }), NOW),
    ).toBe("pit");
  });

  it("a pending approval is a pit stop even while another run is driving", () => {
    expect(
      trackStateOf(
        input({ runtimeStatus: "running", pendingApprovals: 1 }),
        NOW,
      ),
    ).toBe("pit");
  });

  it("paused, or a pause that was asked for, is the red flag", () => {
    expect(trackStateOf(input({ runtimeStatus: "paused" }), NOW)).toBe(
      "red_flag",
    );
    expect(
      trackStateOf(
        input({ controlState: "pause_requested", runtimeStatus: "idle" }),
        NOW,
      ),
    ).toBe("red_flag");
    expect(
      trackStateOf(input({ controlState: "paused", runtimeStatus: null }), NOW),
    ).toBe("red_flag");
  });

  it("a failed last run is broken down", () => {
    expect(trackStateOf(input({ runtimeStatus: "failed" }), NOW)).toBe(
      "broken",
    );
  });

  it("a success inside the window is the finish flag; later it is back at the start", () => {
    expect(
      trackStateOf(
        input({
          runtimeStatus: "succeeded",
          lastSuccessAt: minutesAgo(FINISH_WINDOW_MINUTES - 1),
        }),
        NOW,
      ),
    ).toBe("finish");
    expect(
      trackStateOf(
        input({
          runtimeStatus: "succeeded",
          lastSuccessAt: minutesAgo(FINISH_WINDOW_MINUTES + 1),
        }),
        NOW,
      ),
    ).toBe("start");
    expect(
      trackStateOf(
        input({ runtimeStatus: "succeeded", lastSuccessAt: null }),
        NOW,
      ),
    ).toBe("start");
  });

  it("work already accepted is shown even after an agent is disabled", () => {
    expect(
      trackStateOf(
        input({ implementationStatus: "disabled", runtimeStatus: "running" }),
        NOW,
      ),
    ).toBe("driving");
  });

  it("a disabled agent with nothing running is in the garage", () => {
    expect(
      trackStateOf(
        input({ implementationStatus: "disabled", runtimeStatus: null }),
        NOW,
      ),
    ).toBe("garage");
  });

  it("never invents activity: the only way to drive is a running run", () => {
    const driving = (
      [
        { runtimeStatus: null },
        { runtimeStatus: "idle" },
        { runtimeStatus: "succeeded", lastSuccessAt: minutesAgo(1) },
        { runtimeStatus: "failed" },
        { runtimeStatus: "paused" },
      ] as const
    ).filter((o) => trackStateOf(input(o), NOW) === "driving");
    expect(driving).toEqual([]);
  });
});

describe("trackPosition and trackSummary", () => {
  it("gives every state a position along the lane in [0, 1], garage first and finish last", () => {
    for (const state of TRACK_STATES) {
      const p = trackPosition(state);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
    }
    expect(trackPosition("garage")).toBeLessThan(trackPosition("start"));
    expect(trackPosition("start")).toBeLessThan(trackPosition("driving"));
    expect(trackPosition("driving")).toBeLessThan(trackPosition("finish"));
  });

  it("counts states and counts zero for the others", () => {
    const summary = trackSummary(["garage", "garage", "pit"]);
    expect(summary.garage).toBe(2);
    expect(summary.pit).toBe(1);
    expect(summary.driving).toBe(0);
    expect(Object.keys(summary).sort()).toEqual([...TRACK_STATES].sort());
  });
});

describe("agentShortCode", () => {
  it("uses the initials of the key's words, up to three", () => {
    expect(agentShortCode("sales-advisor")).toBe("SA");
    expect(agentShortCode("pricing-and-database")).toBe("PAD");
    expect(agentShortCode("a-b-c-d")).toBe("ABC");
  });

  it("uses the first three letters of a one-word key", () => {
    expect(agentShortCode("visa")).toBe("VIS");
    expect(agentShortCode("ab")).toBe("AB");
  });

  it("is never empty", () => {
    expect(agentShortCode("")).toBe("?");
    expect(agentShortCode("--")).toBe("?");
  });
});
