import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * The two scroll-linked effects (D-0045): the hero's contour drawing drifts and
 * each journey stage draws its accent line. They are CSS scroll-driven
 * animations, and the rules below are what keeps them from becoming the
 * scroll-reveal that was removed (D-0043): nothing is hidden, only `transform`
 * moves, and a person who asked for no motion, or a browser that cannot do it,
 * gets the finished page.
 */

const root = process.cwd();
const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
const block = css.slice(css.indexOf("Scroll-linked movement (D-0045)"));

describe("scroll-linked movement CSS", () => {
  it("lives inside reduced-motion no-preference and a feature test", () => {
    const motion = block.indexOf(
      "@media (prefers-reduced-motion: no-preference)",
    );
    const supports = block.indexOf("@supports (animation-timeline: scroll())");
    const drift = block.indexOf(".bk-drift {");
    const draw = block.indexOf(".bk-draw::after {");
    expect(motion).toBeGreaterThan(-1);
    expect(supports).toBeGreaterThan(motion);
    expect(drift).toBeGreaterThan(supports);
    expect(draw).toBeGreaterThan(supports);
  });

  it("animates transform only, never opacity or visibility", () => {
    const keyframes = [
      ...block.matchAll(/@keyframes[^{]+\{([\s\S]*?)\n    \}/g),
    ];
    expect(keyframes.length).toBeGreaterThanOrEqual(3);
    for (const [, body] of keyframes) {
      const props = [...body.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      expect(new Set(props)).toEqual(new Set(["transform"]));
    }
    expect(block).not.toMatch(/opacity|visibility/);
  });

  it("is driven by scroll, with no duration or easing of its own", () => {
    expect(block).toMatch(/animation-timeline:\s*scroll\(root block\)/);
    expect(block).toMatch(/animation-timeline:\s*view\(\)/);
    expect(block).not.toMatch(/\d(ms|s)\b/);
    expect(block).not.toContain("cubic-bezier");
  });

  it("draws the journey line from the reading-start side in both directions", () => {
    expect(block).toMatch(/inset-inline-start:\s*-1px/);
    expect(block).toMatch(/transform-origin:\s*left/);
    expect(block).toMatch(
      /\[dir="rtl"\] \.bk-draw::after[\s\S]*?transform-origin:\s*right/,
    );
  });
});

describe("where the effects are used", () => {
  const read = (file: string) => readFileSync(join(root, file), "utf8");

  it("drifts only the two ink heroes, not the small city cards", () => {
    expect(read("src/components/home/Hero.tsx")).toContain("bk-drift");
    expect(read("src/components/how-it-works/HowItWorksView.tsx")).toContain(
      "bk-drift",
    );
    expect(read("src/components/ui/city-card.tsx")).not.toContain("bk-drift");
  });

  it("draws a line on each journey stage of the homepage band", () => {
    expect(read("src/components/home/HowItWorks.tsx")).toContain("bk-draw");
  });
});
