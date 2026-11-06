import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  AgentTrack,
  type TrackCar,
} from "@/components/admin/agents/track/agent-track";
import {
  MAX_ANIMATED,
  animatedKeys,
  driveFrame,
  railFraction,
} from "@/components/admin/agents/track/motion";
import { TRACK_COPY } from "@/components/admin/agents/track/track-copy";
import {
  DRIVE_FROM,
  DRIVE_TO,
  TRACK_STATES,
  trackPosition,
} from "@/server/domain/agent-track";

const car = (over: Partial<TrackCar> = {}): TrackCar => ({
  key: "sales-advisor",
  name: "Sales Advisor Agent",
  code: "SA",
  department: "sales",
  state: "garage",
  task: null,
  lastActivity: null,
  href: "/admin/agents/sales-advisor",
  ...over,
});

const cars = (n: number, over: Partial<TrackCar> = {}) =>
  Array.from({ length: n }, (_, i) =>
    car({ key: `agent-${i}`, name: `Agent ${i}`, code: `A${i}`, ...over }),
  );

const render = (
  props: Partial<Parameters<typeof AgentTrack>[0]> & { cars: TrackCar[] },
) =>
  renderToStaticMarkup(
    <AgentTrack locale="en" agentsEnabled={false} {...props} />,
  );

describe("AgentTrack renders from real data", () => {
  it("draws one car for each agent it is given, however many that is", () => {
    for (const n of [1, 3, 9]) {
      const html = render({ cars: cars(n) });
      expect(html).toContain('data-testid="agent-track"');
      expect(html.match(/data-car="/g)?.length).toBe(n);
    }
  });

  it("says the agents are off, and keeps every car in the garage", () => {
    const html = render({ cars: cars(4), agentsEnabled: false });
    expect(html).toContain("Agents are off. Nothing is running.");
    expect(html.match(/data-state="garage"/g)?.length).toBe(4);
    expect(html).not.toContain('data-state="driving"');
  });

  it("says nothing has reported when agents are on but every car is still in the garage", () => {
    const html = render({ cars: cars(2), agentsEnabled: true });
    expect(html).toContain("No agent has reported yet. Nothing is running.");
    expect(html).not.toContain("Agents are off.");
  });

  it("counts states from the data when something is happening", () => {
    const html = render({
      agentsEnabled: true,
      cars: [
        car({ key: "a", name: "A", state: "driving", task: "Draft" }),
        car({ key: "b", name: "B", state: "pit" }),
        car({ key: "c", name: "C", state: "garage" }),
      ],
    });
    expect(html).toContain("3 agents:");
    expect(html).toContain("1 Driving");
    expect(html).toContain("1 In the pit");
    expect(html).not.toContain("Nothing is running.");
  });

  it("gives every state a text label and an icon, never colour alone", () => {
    const html = render({
      agentsEnabled: true,
      cars: TRACK_STATES.map((state) =>
        car({ key: state, name: `Agent ${state}`, code: state[0], state }),
      ),
    });
    for (const label of Object.values(TRACK_COPY.en.state)) {
      expect(html).toContain(label);
    }
    // Each car carries a state glyph.
    expect(html.match(/data-glyph="/g)?.length).toBe(TRACK_STATES.length);
  });

  it("every car is a labelled button, named with its state", () => {
    const html = render({ cars: cars(1) });
    expect(html).toMatch(/<button[^>]*aria-label="Agent 0: In the garage\./);
  });

  it("the Demo toggle is off by default and its banner is not in the page", () => {
    const html = render({ cars: cars(2) });
    expect(html).toMatch(/role="switch"[^>]*aria-checked="false"/);
    expect(html).not.toContain("Demo: not real activity");
    expect(html).not.toContain('data-testid="track-demo-banner"');
  });

  it("starts in the Track view with a List alternative", () => {
    const html = render({ cars: cars(2) });
    expect(html).toMatch(/aria-pressed="true"[^>]*>Track</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>List</);
  });

  it("reserves a details panel so opening it moves nothing", () => {
    const html = render({ cars: cars(1) });
    expect(html).toContain('data-testid="track-panel"');
    expect(html).toContain("Choose a car to see its agent.");
  });

  it("writes Arabic with Latin digits, and mirrors by direction, not by left or right", () => {
    const html = render({
      locale: "ar",
      cars: [car({ state: "driving" })],
      agentsEnabled: true,
    });
    expect(html).toContain(TRACK_COPY.ar.title);
    expect(html).toContain("عدد الوكلاء: 1");
    expect(html).not.toMatch(/[٠-٩]/);
    expect(html).not.toMatch(/\b(?:ml|mr|pl|pr|left|right)-\d/);
    expect(html).toContain("--bk-flip");
  });
});

describe("the track never touches the network or writes data", () => {
  const source = (name: string) =>
    readFileSync(
      join(process.cwd(), "src/components/admin/agents/track", name),
      "utf8",
    );

  it("the component and its motion have no way to call an API", () => {
    for (const file of ["agent-track.tsx", "motion.ts"]) {
      const text = source(file);
      expect(text, file).not.toMatch(
        /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|router\.refresh/,
      );
    }
  });

  it("uses no raw time or easing: motion is a script frame on transform and opacity only", () => {
    const text = source("agent-track.tsx");
    expect(text).not.toMatch(/ease-(in|out|linear|\[)|transition-all/);
    expect(text).not.toMatch(/animate-/);
  });
});

describe("motion", () => {
  it("never animates more than the limit, and only cars that are driving", () => {
    const list = [
      ...cars(8, { state: "driving" }),
      car({ key: "z", state: "pit" }),
    ];
    const keys = animatedKeys(list);
    expect(keys.length).toBe(MAX_ANIMATED);
    expect(MAX_ANIMATED).toBeLessThanOrEqual(5);
    expect(keys).toEqual(list.slice(0, MAX_ANIMATED).map((c) => c.key));
    expect(animatedKeys(cars(3, { state: "garage" }))).toEqual([]);
  });

  it("drive frames stay on the lane and fade at the ends", () => {
    for (let t = 0; t < 20_000; t += 137) {
      const f = driveFrame(t, 3);
      expect(f.progress).toBeGreaterThanOrEqual(DRIVE_FROM);
      expect(f.progress).toBeLessThanOrEqual(DRIVE_TO);
      expect(f.opacity).toBeGreaterThanOrEqual(0);
      expect(f.opacity).toBeLessThanOrEqual(1);
    }
    expect(driveFrame(0, 0).opacity).toBeLessThan(1);
    const mid = Array.from({ length: 200 }, (_, i) =>
      driveFrame(i * 40, 0),
    ).find((f) => f.opacity === 1);
    expect(mid).toBeDefined();
  });

  it("maps a lane position onto the rail between the start line and the finish", () => {
    expect(railFraction(trackPosition("start"))).toBe(0);
    expect(railFraction(trackPosition("finish"))).toBe(1);
    expect(railFraction(trackPosition("driving"))).toBeGreaterThan(0);
    expect(railFraction(trackPosition("driving"))).toBeLessThan(1);
    expect(railFraction(-5)).toBe(0);
    expect(railFraction(5)).toBe(1);
  });

  it("cars start at different points so they do not move in lockstep", () => {
    expect(driveFrame(1000, 0).progress).not.toBe(driveFrame(1000, 1).progress);
  });
});
