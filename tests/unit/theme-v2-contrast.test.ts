import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { color } from "@/design/tokens";

import { colourTokens } from "./css-tokens";

/** Both v2 preview palettes, in light and dark, measured against WCAG 2.2 AA. */
const CSS = readFileSync(join(process.cwd(), "src/app/theme-v2.css"), "utf-8");
const GLOBAL = readFileSync(
  join(process.cwd(), "src/app/globals.css"),
  "utf-8",
);

function channel(hex: string, i: number): number {
  const v = parseInt(hex.slice(i, i + 2), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
const lum = (hex: string) =>
  0.2126 * channel(hex, 1) +
  0.7152 * channel(hex, 3) +
  0.0722 * channel(hex, 5);
function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Colour tokens of one palette and mode, with the unset ones filled from globals. */
function palette(theme: "b", mode: "light" | "dark") {
  const sel = `html\\[data-bk-theme="${theme}"\\]\\s*\\{([\\s\\S]*?)\\n\\s*\\}`;
  const pattern =
    mode === "light"
      ? new RegExp(sel)
      : new RegExp(`prefers-color-scheme:\\s*dark\\)\\s*\\{\\s*${sel}`);
  const body = CSS.match(pattern)?.[1];
  if (!body) throw new Error(`no ${mode} block for theme ${theme}`);
  // Gradients and shadows are not single colours; the parser would throw.
  const own = colourTokens(
    body
      .split("\n")
      .filter((l) => !/--bk-(grad|shadow)-/.test(l))
      .join("\n"),
  );
  const status = colourTokens(
    mode === "light"
      ? GLOBAL.match(/:root\s*\{([\s\S]*?)\n\}/)![1]
      : GLOBAL.match(
          /prefers-color-scheme:\s*dark\)[\s\S]*?:root\s*\{([\s\S]*?)\n\s*\}/,
        )![1],
  );
  return { ...status, ...own };
}

const TEXT = 4.5;
const NON_TEXT = 3;

for (const theme of ["b"] as const) {
  for (const mode of ["light", "dark"] as const) {
    describe(`theme ${theme} ${mode}`, () => {
      const t = palette(theme, mode);
      const surfaces = ["--bk-paper", "--bk-surface", "--bk-surface-sunken"];
      const text: [string, string][] = [
        ...surfaces.flatMap((s): [string, string][] => [
          ["--bk-ink", s],
          ["--bk-ink-muted", s],
          ["--bk-accent", s],
          ["--bk-accent-2-strong", s],
          ["--bk-success", s],
          ["--bk-warning", s],
          ["--bk-danger", s],
        ]),
        ["--bk-accent-ink", "--bk-accent"],
        ["--bk-accent-ink", "--bk-accent-hover"],
        ["--bk-accent", "--bk-accent-subtle"],
        ["--bk-ink", "--bk-accent-subtle"],
        ["--bk-accent-2-ink", "--bk-accent-2"],
        ["--bk-accent-2-strong", "--bk-accent-2-subtle"],
        ["--bk-band-ink", "--bk-band"],
        ["--bk-band-muted", "--bk-band"],
        ["--bk-band-accent", "--bk-band"],
        ["--bk-selection-ink", "--bk-selection"],
      ];
      for (const [fg, bg] of text) {
        it(`${fg} on ${bg} is at least ${TEXT}:1`, () => {
          expect(contrast(t[fg], t[bg])).toBeGreaterThanOrEqual(TEXT);
        });
      }
      for (const s of surfaces) {
        it(`control border on ${s} is at least ${NON_TEXT}:1`, () => {
          expect(
            contrast(t["--bk-control-border"], t[s]),
          ).toBeGreaterThanOrEqual(NON_TEXT);
        });
      }
    });
  }
}

/** Every stop of a gradient a band text sits on must keep band text at 4.5:1. */
function gradientStops(theme: "b" | "base", mode: "light" | "dark") {
  const src =
    theme === "base"
      ? mode === "light"
        ? GLOBAL.slice(GLOBAL.indexOf("v2 additions"))
        : GLOBAL.slice(
            GLOBAL.indexOf(
              "prefers-color-scheme: dark",
              GLOBAL.indexOf("v2 additions"),
            ),
          )
      : CSS;
  const sel =
    theme === "base"
      ? ""
      : mode === "light"
        ? `html\\[data-bk-theme="${theme}"\\]\\s*\\{`
        : `prefers-color-scheme:\\s*dark\\)\\s*\\{\\s*html\\[data-bk-theme="${theme}"\\]\\s*\\{`;
  const start = sel ? src.search(new RegExp(sel)) : 0;
  const end = src.indexOf(mode === "light" ? "\n}" : "\n  }", start);
  const body = src.slice(start, end);
  const out: Record<string, string[]> = {};
  for (const [, name, value] of body.matchAll(
    /(--bk-grad-(?:hero|tile-\d))\s*:\s*([^;]+);/g,
  )) {
    out[name] = [...value.matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]);
  }
  return out;
}

for (const theme of ["base", "b"] as const) {
  for (const mode of ["light", "dark"] as const) {
    describe(`band gradients, ${theme} ${mode}`, () => {
      const t = theme === "base" ? null : palette(theme, mode);
      const ink = t
        ? t["--bk-band-ink"]
        : color["band-ink"][mode].toLowerCase();
      const muted = t
        ? t["--bk-band-muted"]
        : color["band-muted"][mode].toLowerCase();
      const stops = gradientStops(theme, mode);
      it("declares the hero gradient", () => {
        expect(stops["--bk-grad-hero"]?.length).toBeGreaterThanOrEqual(2);
      });
      for (const [name, colours] of Object.entries(stops)) {
        for (const colour of colours) {
          it(`${name} ${colour} keeps band text readable`, () => {
            expect(contrast(ink, colour)).toBeGreaterThanOrEqual(TEXT);
            expect(contrast(muted, colour)).toBeGreaterThanOrEqual(TEXT);
          });
        }
      }
    });
  }
}

describe("department colours", () => {
  const DEPTS = [
    "sales",
    "marketing",
    "finance",
    "support",
    "operations",
    "engineering",
  ];
  const block = (mode: "light" | "dark") => {
    const from = GLOBAL.indexOf("Department colours for the admin pages");
    const rest = GLOBAL.slice(from);
    const start =
      mode === "light"
        ? rest.indexOf(":root {")
        : rest.indexOf("prefers-color-scheme: dark");
    const end = rest.indexOf("\n}", mode === "light" ? start : start + 40);
    return colourTokens(rest.slice(start, end));
  };
  for (const mode of ["light", "dark"] as const) {
    const dept = block(mode);
    for (const surfaceName of ["paper", "surface", "surface-sunken"]) {
      const bg = color[surfaceName as "paper"][mode].toLowerCase();
      for (const d of DEPTS) {
        it(`${d} is 3:1 on ${surfaceName}, ${mode}`, () => {
          expect(contrast(dept[`--bk-dept-${d}`], bg)).toBeGreaterThanOrEqual(
            3,
          );
        });
      }
    }
  }
});
