"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { Heading } from "@/components/ui/heading";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";
import type { AgentDepartment } from "@/server/domain/agent-org";
import {
  TRACK_STATES,
  trackPosition,
  trackSummary,
  type TrackState,
} from "@/server/domain/agent-track";

import { animatedKeys, driveFrame, railFraction } from "./motion";
import { TRACK_COPY } from "./track-copy";

/**
 * The Agent Race Track (D-0063): one car for each agent on the Control Room.
 *
 * A car's place comes from the state the page already has (`track` on the
 * organisation roster) and from nothing else. It never calls the API and never
 * writes anything. The Demo switch swaps in labelled sample cars for the idea of
 * it; it is local to this component and off by default.
 *
 * Motion (D-0034): the cars that are really driving move by one script frame
 * that sets only `translate` and `opacity`; at most five move at once; it stops
 * when the tab is hidden and does not start under `prefers-reduced-motion`.
 * Positions are a fraction of the rail's own width, mirrored by `--bk-flip`, so
 * cars drive toward the inline end in Arabic with no measuring.
 */

export interface TrackCar {
  key: string;
  name: string;
  /** Short code written on the car, such as `SA`. */
  code: string;
  department: AgentDepartment | null;
  state: TrackState;
  task: string | null;
  /** Already formatted for the reader (UTC, Latin digits), or null. */
  lastActivity: string | null;
  href: string;
}

const DEMO_STATES: readonly TrackState[] = [
  "driving",
  "pit",
  "driving",
  "start",
  "finish",
  "broken",
  "driving",
  "red_flag",
];

/** Sample cars for the Demo switch. Same agents, invented states, no task or time. */
function demoCars(cars: readonly TrackCar[]): TrackCar[] {
  return cars.map((car, index) => ({
    ...car,
    state: DEMO_STATES[index % DEMO_STATES.length]!,
    task: null,
    lastActivity: null,
  }));
}

/** Where the car's mover sits. The garage is a fixed step back; the rest is a fraction of the rail. */
function moverTranslate(state: TrackState): string {
  if (state === "garage") return "calc(var(--bk-flip) * -4.375rem) 0";
  const percent = (railFraction(trackPosition(state)) * 100).toFixed(2);
  return `calc(var(--bk-flip) * ${percent}%) 0`;
}

const BODY: Record<TrackState, string> = {
  garage: "fill-surface-sunken stroke-line-strong",
  start: "fill-surface stroke-ink",
  driving: "fill-accent stroke-accent",
  pit: "fill-warning-subtle stroke-warning",
  red_flag: "fill-danger-subtle stroke-danger",
  broken: "fill-danger-subtle stroke-danger",
  finish: "fill-success-subtle stroke-success",
};

const CODE_COLOUR: Record<TrackState, string> = {
  garage: "text-ink-muted",
  start: "text-ink",
  driving: "text-accent-ink",
  pit: "text-ink",
  red_flag: "text-ink",
  broken: "text-ink",
  finish: "text-ink",
};

const GLYPH: Record<TrackState, string[]> = {
  garage: ["M3 21V9l9-6 9 6v12", "M9 21v-7h6v7"],
  start: ["M7 4l13 8-13 8z"],
  driving: ["M13 2 4 14h7l-1 8 9-12h-7z"],
  pit: ["M12 7v5l3 2", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"],
  red_flag: ["M5 22V3", "M5 4h13l-3 4.5L18 13H5"],
  broken: ["M18 6 6 18", "m6 6 12 12"],
  finish: ["M20 6 9 17l-5-5"],
};

function Glyph({ state }: { state: TrackState }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-2.5"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {GLYPH[state].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

function CarSprite({ state }: { state: TrackState }) {
  return (
    <svg
      viewBox="0 0 64 28"
      className="bk-mirror h-7 w-16"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 20c0-3 2-5 5-6l8-2 6-7c1-1 3-2 5-2h13c2 0 4 1 5 2l5 6 7 2c3 1 5 3 5 6v2H3z"
        className={BODY[state]}
        strokeWidth={1.5}
        strokeDasharray={state === "broken" ? "3 2" : undefined}
      />
      <circle cx="17" cy="22" r="4.5" className="fill-ink stroke-surface" />
      <circle cx="48" cy="22" r="4.5" className="fill-ink stroke-surface" />
    </svg>
  );
}

export function AgentTrack({
  cars,
  locale,
  agentsEnabled,
}: {
  cars: readonly TrackCar[];
  locale: Locale;
  /** Whether the website's own agents are switched on (`AI_AGENTS_ENABLED`). */
  agentsEnabled: boolean;
}) {
  const copy = TRACK_COPY[locale];
  const [view, setView] = useState<"track" | "list">("track");
  const [demo, setDemo] = useState(false);
  const [pinned, setPinned] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const shown = useMemo(
    () => (demo ? demoCars(cars) : [...cars]),
    [demo, cars],
  );
  const movers = useRef(new Map<string, HTMLDivElement>());

  // What is said above the track: honest about "off" and "nothing reported".
  const counts = trackSummary(shown.map((c) => c.state));
  const anyActive = TRACK_STATES.some((s) => s !== "garage" && counts[s] > 0);
  const summary = demo
    ? copy.summary.counts(shown.length, countsText(counts, copy))
    : anyActive
      ? copy.summary.counts(shown.length, countsText(counts, copy))
      : agentsEnabled
        ? copy.summary.noneReported
        : copy.summary.off;

  // Say only meaningful changes of the real state, never the first render and
  // never while the Demo is on. Worked out while rendering from the last states
  // seen, so no effect has to set state.
  const signature = cars.map((c) => `${c.key}:${c.state}`).join("|");
  const [seen, setSeen] = useState(() => ({
    signature,
    states: new Map(cars.map((c) => [c.key, c.state] as const)),
  }));
  if (seen.signature !== signature) {
    const said: string[] = [];
    for (const car of cars) {
      const was = seen.states.get(car.key);
      if (
        !demo &&
        was !== undefined &&
        was !== car.state &&
        (car.state === "pit" ||
          car.state === "red_flag" ||
          car.state === "broken" ||
          car.state === "finish")
      ) {
        said.push(copy.announce(car.name, copy.state[car.state]));
      }
    }
    setSeen({
      signature,
      states: new Map(cars.map((c) => [c.key, c.state] as const)),
    });
    if (said.length > 0) setAnnouncement(said.join(" "));
  }

  // Motion: one script frame for the (at most five) cars really driving.
  const driving = animatedKeys(shown);
  const drivingSignature = driving.join("|");
  useEffect(() => {
    if (view !== "track" || drivingSignature === "") return;
    const keys = drivingSignature.split("|");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const elements = movers.current;
    let frame = 0;

    const tick = (now: number) => {
      keys.forEach((key, index) => {
        const element = elements.get(key);
        if (!element) return;
        const f = driveFrame(now, index);
        const percent = (railFraction(f.progress) * 100).toFixed(2);
        element.style.translate = `calc(var(--bk-flip) * ${percent}%) 0`;
        element.style.opacity = String(f.opacity);
      });
      frame = requestAnimationFrame(tick);
    };
    const settle = () => {
      for (const key of keys) {
        const element = elements.get(key);
        if (!element) continue;
        element.style.translate = moverTranslate("driving");
        element.style.opacity = "";
      }
    };
    const start = () => {
      if (frame === 0 && !reduce.matches && !document.hidden) {
        frame = requestAnimationFrame(tick);
      }
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    const onReduce = () => {
      if (reduce.matches) {
        stop();
        settle();
      } else start();
    };

    document.addEventListener("visibilitychange", onVisibility);
    reduce.addEventListener("change", onReduce);
    start();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      reduce.removeEventListener("change", onReduce);
      stop();
      for (const key of keys) {
        const element = elements.get(key);
        if (element) element.style.opacity = "";
      }
    };
  }, [drivingSignature, view]);

  if (cars.length === 0) return null;

  const activeKey = peek ?? pinned;
  const active = shown.find((c) => c.key === activeKey) ?? null;

  return (
    <section
      aria-labelledby="track-title"
      data-testid="agent-track"
      className="mt-8"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setPinned(null);
          setPeek(null);
        }
      }}
    >
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        <defs>
          <pattern
            id="track-checker"
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <rect width="4" height="4" className="fill-ink" />
            <rect x="4" y="4" width="4" height="4" className="fill-ink" />
          </pattern>
        </defs>
      </svg>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <Heading level={2} size="h2" id="track-title">
            {copy.title}
          </Heading>
          <p className="text-ink-muted mt-2 text-sm">{copy.lead}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div
            role="group"
            aria-label={copy.view.label}
            className="border-control-border rounded-control inline-flex border p-0.5"
          >
            {(["track", "list"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={cn(
                  "rounded-control min-h-9 px-3 text-sm font-medium",
                  view === value
                    ? "bg-accent text-accent-ink"
                    : "text-ink hover:bg-surface-sunken",
                )}
              >
                {copy.view[value]}
              </button>
            ))}
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={demo}
            aria-describedby="track-demo-hint"
            onClick={() => {
              setDemo((value) => !value);
              setPinned(null);
              setPeek(null);
            }}
            className="inline-flex min-h-9 items-center gap-2 text-sm font-medium"
          >
            <span
              aria-hidden="true"
              className={cn(
                "relative block h-5 w-9 shrink-0 rounded-full border",
                demo
                  ? "border-accent bg-accent"
                  : "border-control-border bg-surface-sunken",
              )}
            >
              <span
                className="bg-surface border-line-strong ease-standard absolute start-0.5 top-0.5 block size-3.5 rounded-full border transition-[translate] duration-120 motion-reduce:transition-none"
                style={{
                  translate: demo ? "calc(var(--bk-flip) * 1rem) 0" : "0 0",
                }}
              />
            </span>
            <span>{copy.demo.label}</span>
            <span aria-hidden="true" className="text-ink-muted font-normal">
              {demo ? copy.demo.on : copy.demo.off}
            </span>
          </button>
          <span id="track-demo-hint" className="sr-only">
            {copy.demo.hint}
          </span>
        </div>
      </div>

      <p id="track-summary" className="mt-4 text-sm font-medium">
        {summary}
      </p>
      {demo && (
        <p
          role="note"
          data-testid="track-demo-banner"
          className="border-warning bg-warning-subtle rounded-control mt-3 border p-3 text-sm"
        >
          {copy.demo.banner}
        </p>
      )}

      {view === "track" ? (
        <div
          role="group"
          aria-label={copy.trackLabel}
          aria-describedby="track-summary"
          className="border-line bg-surface rounded-panel mt-4 border p-3 sm:p-4"
        >
          <div className="sm:grid sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-3">
            <div />
            <div
              aria-hidden="true"
              className="text-ink-muted relative h-5 text-xs"
            >
              <span className="absolute start-0">{copy.marks.garage}</span>
              <span className="absolute inset-y-0 start-[4.75rem] w-[calc(100%-9.5rem)]">
                <span className="absolute start-0">{copy.marks.start}</span>
                <span className="absolute start-[46%]">{copy.marks.pit}</span>
              </span>
              <span className="absolute end-0">{copy.marks.finish}</span>
            </div>
          </div>
          <ul className="mt-1 space-y-2">
            {shown.map((car) => {
              const stateLabel = copy.state[car.state];
              const moving = driving.includes(car.key);
              return (
                <li
                  key={car.key}
                  data-car={car.key}
                  data-state={car.state}
                  className="sm:grid sm:grid-cols-[13rem_minmax(0,1fr)] sm:items-center sm:gap-3"
                >
                  <div className="mb-1 flex items-baseline justify-between gap-2 sm:mb-0 sm:block">
                    <span className="block truncate text-sm font-medium">
                      <bdi>{car.name}</bdi>
                    </span>
                    <span className="text-ink-muted block text-xs">
                      {stateLabel}
                    </span>
                  </div>
                  <div className="border-line bg-paper rounded-control relative h-10 overflow-hidden border">
                    <span
                      aria-hidden="true"
                      className="border-line absolute inset-x-0 top-1/2 border-t border-dashed"
                    />
                    <span
                      aria-hidden="true"
                      className="bg-surface-sunken border-line absolute inset-y-0 start-0 w-[4.75rem] border-e"
                    />
                    <span
                      aria-hidden="true"
                      className="border-line-strong absolute inset-y-0 start-[4.75rem] border-s-2"
                    />
                    <svg
                      aria-hidden="true"
                      className="absolute inset-y-0 end-0 h-full w-[4.75rem] opacity-40"
                    >
                      <rect
                        width="100%"
                        height="100%"
                        fill="url(#track-checker)"
                      />
                    </svg>
                    <div className="absolute inset-y-0 start-[4.75rem] w-[calc(100%-9.5rem)]">
                      <span
                        aria-hidden="true"
                        className="border-warning bg-warning-subtle absolute inset-y-0 start-[46%] w-[20%] border-x border-dashed opacity-60"
                      />
                      <div
                        data-mover={car.key}
                        ref={(element) => {
                          if (element) movers.current.set(car.key, element);
                          else movers.current.delete(car.key);
                        }}
                        className={cn(
                          "absolute inset-0",
                          !moving &&
                            "ease-emphasised transition-[translate,opacity] duration-320 motion-reduce:transition-none",
                        )}
                        style={{ translate: moverTranslate(car.state) }}
                      >
                        <button
                          type="button"
                          aria-label={copy.carLabel(car.name, stateLabel)}
                          aria-pressed={pinned === car.key}
                          onClick={() =>
                            setPinned((key) =>
                              key === car.key ? null : car.key,
                            )
                          }
                          onPointerEnter={() => setPeek(car.key)}
                          onPointerLeave={() =>
                            setPeek((key) => (key === car.key ? null : key))
                          }
                          onFocus={() => setPeek(car.key)}
                          onBlur={() =>
                            setPeek((key) => (key === car.key ? null : key))
                          }
                          className="rounded-control absolute inset-y-0 start-0 my-auto block h-7 w-16"
                        >
                          <CarSprite state={car.state} />
                          <span
                            dir="ltr"
                            className={cn(
                              "absolute inset-x-0 bottom-2 text-center text-[0.6875rem] leading-none font-semibold",
                              CODE_COLOUR[car.state],
                            )}
                          >
                            {car.code}
                          </span>
                          <span
                            data-glyph={car.state}
                            className="border-line bg-surface text-ink absolute -end-1 -top-1 grid size-4 place-items-center rounded-full border"
                          >
                            <Glyph state={car.state} />
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <ul
          aria-label={copy.listLabel}
          className="divide-line border-line bg-surface rounded-panel mt-4 divide-y border"
        >
          {shown.map((car) => (
            <li
              key={car.key}
              className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm"
            >
              <Link
                href={car.href}
                className="font-medium hover:underline focus-visible:underline"
              >
                <bdi>{car.name}</bdi>
              </Link>
              <span className="text-ink-muted">{copy.state[car.state]}</span>
            </li>
          ))}
        </ul>
      )}

      <div
        data-testid="track-panel"
        className="border-line bg-surface rounded-card mt-4 min-h-32 border p-4"
      >
        {active ? (
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Heading level={3} size="h3">
                <bdi>{active.name}</bdi>
              </Heading>
              {pinned !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setPinned(null);
                    setPeek(null);
                  }}
                  className="text-accent min-h-9 px-2 text-sm underline underline-offset-4"
                >
                  {copy.panel.close}
                </button>
              )}
            </div>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-ink-muted">{copy.panel.department}</dt>
                <dd>
                  {active.department
                    ? copy.department[active.department]
                    : copy.noDepartment}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">{copy.panel.state}</dt>
                <dd>
                  {copy.state[active.state]}. {copy.stateHint[active.state]}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">{copy.panel.task}</dt>
                <dd>
                  {active.task ? <bdi>{active.task}</bdi> : copy.panel.noTask}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">{copy.panel.lastActivity}</dt>
                <dd>{active.lastActivity ?? copy.panel.never}</dd>
              </div>
            </dl>
            <Link
              href={active.href}
              className="text-accent mt-3 inline-block text-sm underline underline-offset-4"
            >
              {copy.panel.open}
            </Link>
          </div>
        ) : (
          <p className="text-ink-muted text-sm">{copy.panel.empty}</p>
        )}
      </div>

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </section>
  );
}

function countsText(
  counts: Record<TrackState, number>,
  copy: (typeof TRACK_COPY)["en"],
): string {
  return TRACK_STATES.filter((state) => counts[state] > 0)
    .map((state) => copy.summary.part(counts[state], copy.state[state]))
    .join(copy.summary.join);
}
