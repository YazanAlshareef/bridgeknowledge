import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { JourneyBackdrop } from "@/components/home/JourneyBackdrop";
import {
  activeIndex,
  linkBackdrop,
  scrollProgress,
  type BackdropEnv,
} from "@/components/visual/scroll-backdrop";
import { CITY_PHOTOS } from "@/lib/city-photos";

import { colourTokens } from "./css-tokens";

describe("scrollProgress", () => {
  it("is 0 when the band is just entering and 1 when it has just left", () => {
    expect(scrollProgress({ top: 800, height: 1000 }, 800)).toBe(0);
    expect(scrollProgress({ top: -1000, height: 1000 }, 800)).toBe(1);
  });
  it("is half way in the middle and clamped outside", () => {
    expect(scrollProgress({ top: -100, height: 1000 }, 800)).toBeCloseTo(0.5);
    expect(scrollProgress({ top: 5000, height: 1000 }, 800)).toBe(0);
    expect(scrollProgress({ top: -9000, height: 1000 }, 800)).toBe(1);
    expect(scrollProgress({ top: 0, height: 0 }, 800)).toBe(0);
  });
});

describe("activeIndex", () => {
  it("splits the scroll into equal slices", () => {
    expect(
      [0, 0.32, 0.34, 0.66, 0.67, 1].map((p) => activeIndex(p, 3)),
    ).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it("never leaves the range and tolerates bad input", () => {
    expect(activeIndex(-1, 3)).toBe(0);
    expect(activeIndex(9, 3)).toBe(2);
    expect(activeIndex(Number.NaN, 3)).toBe(0);
    expect(activeIndex(0.9, 1)).toBe(0);
    expect(activeIndex(0.9, 0)).toBe(0);
  });
});

function fakeEnv(reduced: boolean) {
  let scroll: () => void = () => {};
  const unlisten = vi.fn();
  let queue: (() => void)[] = [];
  let scheduled = 0;
  const env: BackdropEnv = {
    reducedMotion: () => reduced,
    viewportHeight: () => 800,
    frame: (cb) => {
      scheduled += 1;
      queue.push(cb);
      return () => {
        queue = queue.filter((f) => f !== cb);
      };
    },
    listen: (cb) => {
      scroll = cb;
      return unlisten;
    },
  };
  const flush = () => {
    const run = queue;
    queue = [];
    run.forEach((f) => f());
  };
  return {
    env,
    scroll: () => scroll(),
    unlisten,
    flush,
    scheduled: () => scheduled,
    queued: () => queue.length,
  };
}

function fakeSection(top: number, height = 1000) {
  const state = { top };
  const section = {
    getBoundingClientRect: () => ({ top: state.top, height }),
  } as unknown as Element;
  return { section, state };
}

function fakeTarget() {
  const attrs = new Map<string, string>();
  const target = {
    getAttribute: (k: string) => attrs.get(k) ?? null,
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
    removeAttribute: (k: string) => void attrs.delete(k),
  } as unknown as Element;
  return { target, attrs };
}

describe("linkBackdrop", () => {
  it("follows the scroll and cleans up", () => {
    const { env, scroll, unlisten, flush } = fakeEnv(false);
    const { section, state } = fakeSection(800);
    const { target, attrs } = fakeTarget();
    const stop = linkBackdrop(section, target, 3, env);
    flush();
    expect(attrs.get("data-active")).toBe("0");
    state.top = -100;
    scroll();
    flush();
    expect(attrs.get("data-active")).toBe("1");
    state.top = -900;
    scroll();
    flush();
    expect(attrs.get("data-active")).toBe("2");
    stop();
    expect(unlisten).toHaveBeenCalled();
    expect(attrs.has("data-active")).toBe(false);
  });

  it("coalesces many scroll events in one frame into one update", () => {
    const { env, scroll, flush, scheduled, queued } = fakeEnv(false);
    const { section, state } = fakeSection(800);
    const { target, attrs } = fakeTarget();
    linkBackdrop(section, target, 3, env);
    flush();
    const before = scheduled();
    state.top = -900;
    scroll();
    scroll();
    scroll();
    expect(scheduled() - before).toBe(1);
    expect(queued()).toBe(1);
    expect(attrs.get("data-active")).toBe("0");
    flush();
    expect(attrs.get("data-active")).toBe("2");
    scroll();
    expect(scheduled() - before).toBe(2);
  });

  it("cancels a pending frame when stopped", () => {
    const { env, queued } = fakeEnv(false);
    const { section } = fakeSection(800);
    const { target } = fakeTarget();
    const stop = linkBackdrop(section, target, 3, env);
    expect(queued()).toBe(1);
    stop();
    expect(queued()).toBe(0);
  });

  it("does nothing under reduced motion: the static first photograph stays", () => {
    const { env, unlisten } = fakeEnv(true);
    const { section } = fakeSection(-100);
    const { target, attrs } = fakeTarget();
    const stop = linkBackdrop(section, target, 3, env);
    expect(attrs.size).toBe(0);
    stop();
    expect(unlisten).not.toHaveBeenCalled();
  });

  it("does nothing for a single photograph", () => {
    const { env } = fakeEnv(false);
    const { section } = fakeSection(-100);
    const { target, attrs } = fakeTarget();
    linkBackdrop(section, target, 1, env);
    expect(attrs.size).toBe(0);
  });
});

describe("the journey backdrop", () => {
  const html = renderToStaticMarkup(<JourneyBackdrop />);

  it("renders every photograph, decorative, from credited city photos", () => {
    const slides = html.match(/data-slide="\d"/g) ?? [];
    expect(slides).toHaveLength(3);
    for (const city of ["oxford", "toronto", "sydney"]) {
      expect(CITY_PHOTOS[city]).toBeDefined();
      expect(html).toContain(CITY_PHOTOS[city].file);
    }
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toMatch(/fetchpriority="high"/i);
    expect(html).not.toMatch(/data-active/);
  });
});

describe("the backdrop stylesheet", () => {
  const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");
  it("shows the first slide by default, before any script runs", () => {
    expect(CSS).toMatch(
      /\.bk-backdrop-slide\[data-slide="0"\]\s*\{\s*opacity:\s*1;/,
    );
  });
  it("has a selector for exactly the three slides", () => {
    expect(CSS).not.toContain('data-active="3"');
    expect(CSS).toContain('data-active="2"');
  });
});

describe("the backdrop scrim keeps text readable on the brightest pixel", () => {
  const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");
  const src = readFileSync(
    join(process.cwd(), "src/components/home/JourneyBackdrop.tsx"),
    "utf-8",
  );
  const light = colourTokens(CSS.match(/:root\s*\{([\s\S]*?)\n\}/)![1]);
  const dark = {
    ...light,
    ...colourTokens(
      CSS.match(
        /prefers-color-scheme:\s*dark\)[\s\S]*?:root\s*\{([\s\S]*?)\n\s*\}/,
      )![1],
    ),
  };
  const opacity =
    Number(src.match(/bg-hero-scrim[^"]*\bopacity-(\d+)/)?.[1]) / 100;
  const ch = (hex: string, i: number) =>
    parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const lum = (hex: string) => {
    const [r, g, b] = [0, 1, 2].map((i) => {
      const c = ch(hex, i) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const overWhite = (scrim: string) =>
    `#${[0, 1, 2]
      .map((i) =>
        Math.round(opacity * ch(scrim, i) + (1 - opacity) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;

  it("sets a readable opacity", () => {
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
  });
  for (const [mode, tokens] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    for (const text of ["--bk-band-ink", "--bk-band-muted"]) {
      it(`${mode}: ${text} is at least 4.5:1`, () => {
        const r = ratio(tokens[text], overWhite(tokens["--bk-hero-scrim"]));
        expect(r, `${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
