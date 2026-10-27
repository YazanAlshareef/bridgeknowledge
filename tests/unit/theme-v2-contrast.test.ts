import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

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
function palette(theme: "a" | "b", mode: "light" | "dark") {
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

for (const theme of ["a", "b"] as const) {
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
