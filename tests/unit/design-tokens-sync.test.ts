import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  color,
  grain,
  motion,
  radius,
  shadow,
  space,
  type,
} from "@/design/tokens";

import { colourTokens, normaliseHex } from "./css-tokens";

/**
 * src/design/tokens.ts is the typed source; src/app/globals.css mirrors it.
 * If they drift, the site and any native app built from the typed source
 * quietly disagree about the brand. This test names the token that differs.
 */

const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");

function block(pattern: RegExp): string {
  const match = CSS.match(pattern);
  if (!match) throw new Error(`token block not found: ${pattern}`);
  return match[1];
}

const lightBlock = block(/:root\s*\{([\s\S]*?)\n\}/);
const darkBlock = block(
  /prefers-color-scheme:\s*dark\)[\s\S]*?:root\s*\{([\s\S]*?)\n\s*\}/,
);
const themeBlock = block(/@theme inline\s*\{([\s\S]*?)\n\}/);

/** `--name: value;` declarations, whitespace-normalised, comments removed. */
function declarations(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  const clean = body.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, name, value] of clean.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) {
    out[name] = value.replace(/\s+/g, " ").trim().toLowerCase();
  }
  return out;
}

const light = declarations(lightBlock);
const dark = declarations(darkBlock);
const theme = declarations(themeBlock);

const norm = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Colour tokens, read by the shared parser. It accepts 3, 4, 6 and 8 digit hex
 * and THROWS on any other colour syntax, so a token written as `rgb(...)` or
 * `oklch(...)` fails here instead of escaping the comparison below.
 */
const lightColours = colourTokens(lightBlock);
const darkColours = colourTokens(darkBlock);

describe("design tokens: tokens.ts and globals.css agree", () => {
  for (const [key, pair] of Object.entries(color)) {
    it(`colour --bk-${key} matches in light and dark`, () => {
      expect(
        lightColours[`--bk-${key}`],
        `--bk-${key} is missing from the light :root block`,
      ).toBe(normaliseHex(pair.light));
      expect(
        darkColours[`--bk-${key}`],
        `--bk-${key} is missing from the dark block or differs from tokens.ts`,
      ).toBe(normaliseHex(pair.dark));
    });
  }

  it("has no colour in the CSS that tokens.ts does not declare", () => {
    for (const [mode, decls] of [
      ["light", lightColours],
      ["dark", darkColours],
    ] as const) {
      const extra = Object.keys(decls)
        .map((name) => name.replace(/^--bk-/, ""))
        .filter((key) => !(key in color));
      expect(
        extra,
        `${mode}: colour tokens in globals.css but not in tokens.ts: ${extra.join(", ")}`,
      ).toEqual([]);
    }
  });

  for (const [key, value] of Object.entries(radius)) {
    if (key === "pill") continue; // a Tailwind built-in shape, not a CSS var
    it(`radius --bk-radius-${key} matches`, () => {
      expect(light[`--bk-radius-${key}`], `--bk-radius-${key}`).toBe(value);
    });
  }

  for (const [step, value] of Object.entries(space)) {
    it(`space --bk-space-${step} matches`, () => {
      expect(light[`--bk-space-${step}`], `--bk-space-${step}`).toBe(value);
    });
  }

  for (const [name, values] of Object.entries(shadow)) {
    it(`shadow --bk-shadow-${name} matches in light and dark`, () => {
      expect(light[`--bk-shadow-${name}`], `light --bk-shadow-${name}`).toBe(
        norm(values.light),
      );
      expect(dark[`--bk-shadow-${name}`], `dark --bk-shadow-${name}`).toBe(
        norm(values.dark),
      );
    });
  }

  it("grain --bk-grain-opacity matches", () => {
    expect(light["--bk-grain-opacity"], "--bk-grain-opacity").toBe(
      String(grain.opacity),
    );
  });

  for (const [name, ms] of Object.entries(motion.duration)) {
    it(`duration --bk-duration-${name} matches`, () => {
      expect(light[`--bk-duration-${name}`], `--bk-duration-${name}`).toBe(
        `${ms}ms`,
      );
    });
  }

  for (const [name, curve] of Object.entries(motion.easing)) {
    it(`easing --bk-ease-${name} matches`, () => {
      expect(light[`--bk-ease-${name}`], `--bk-ease-${name}`).toBe(norm(curve));
    });
  }

  for (const [name, spec] of Object.entries(type.scale)) {
    if (name === "body" || name === "small") continue; // Tailwind's own sizes
    it(`type text-${name} matches`, () => {
      expect(theme[`--text-${name}`], `--text-${name}`).toBe(norm(spec.size));
      if ("lineHeight" in spec) {
        expect(
          theme[`--text-${name}--line-height`],
          `--text-${name}--line-height`,
        ).toBe(norm(spec.lineHeight));
      }
      if ("tracking" in spec) {
        expect(
          theme[`--text-${name}--letter-spacing`],
          `--text-${name}--letter-spacing`,
        ).toBe(norm(spec.tracking));
      }
    });
  }

  it("font family --font-sans matches", () => {
    expect(theme["--font-sans"]).toBe(norm(type.family.sans));
  });
});
