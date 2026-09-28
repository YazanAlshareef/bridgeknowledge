import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Contrast and completeness checks on the design tokens.
 *
 * `--bk-text-inverted` was declared once in `:root` and never overridden for
 * dark mode, while `--bk-primary` flips to a bright teal there. White on that
 * teal is 1.86:1 — a primary button's label was very nearly invisible in dark
 * mode. Nothing caught it: the CSS is valid, the build passes, and no
 * component is wrong. Only measuring the pair finds it.
 *
 * So this file measures the pairs, in both modes, from the real stylesheet.
 */

const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");

function declarations(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(
    /(--bk-[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g,
  )) {
    out[name] = value.toLowerCase();
  }
  return out;
}

function section(pattern: RegExp): Record<string, string> {
  const match = CSS.match(pattern);
  if (!match) throw new Error(`token block not found: ${pattern}`);
  return declarations(match[1]);
}

const light = section(/:root\s*\{([\s\S]*?)\n\}/);
const darkOverrides = section(
  /prefers-color-scheme:\s*dark\)[\s\S]*?:root\s*\{([\s\S]*?)\n\s*\}/,
);
// Dark mode inherits anything it does not override — which is exactly how the
// bug happened, so the test models it the same way.
const dark = { ...light, ...darkOverrides };

/** WCAG 2.1 relative luminance. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  );
  const linear = channels.map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * Every foreground/background pairing the components actually use.
 *
 * Add a row here when a component introduces a new pairing. A pair that is
 * rendered but not listed is simply unmeasured, which is how the last one got
 * through.
 */
const PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["--bk-text", "--bk-surface"],
  ["--bk-text", "--bk-surface-raised"],
  ["--bk-text", "--bk-surface-muted"],
  ["--bk-text", "--bk-primary-subtle"],
  ["--bk-text", "--bk-accent-subtle"],
  ["--bk-text-muted", "--bk-surface"],
  ["--bk-text-muted", "--bk-surface-raised"],
  ["--bk-text-muted", "--bk-surface-muted"],
  // Timestamps on the viewer's own messages (MessageThread).
  ["--bk-text-muted", "--bk-primary-subtle"],
  // The pair that was broken: a button label on the brand colour.
  ["--bk-text-inverted", "--bk-primary"],
  ["--bk-text-inverted", "--bk-primary-hover"],
  ["--bk-primary", "--bk-surface"],
  ["--bk-primary", "--bk-surface-muted"],
  ["--bk-primary", "--bk-surface-raised"],
  ["--bk-primary", "--bk-primary-subtle"],
  ["--bk-accent", "--bk-surface"],
  ["--bk-accent", "--bk-surface-muted"],
  ["--bk-accent", "--bk-accent-subtle"],
  ["--bk-danger", "--bk-surface"],
  ["--bk-success", "--bk-surface"],
  ["--bk-warning", "--bk-surface"],
];

/** WCAG 2.1 AA for body text. */
const AA_NORMAL = 4.5;

describe("design token contrast", () => {
  for (const mode of ["light", "dark"] as const) {
    const tokens = mode === "light" ? light : dark;

    describe(mode, () => {
      for (const [fg, bg] of PAIRS) {
        it(`${fg} on ${bg} meets AA`, () => {
          const foreground = tokens[fg];
          const background = tokens[bg];

          expect(foreground, `${fg} is not defined in ${mode}`).toBeDefined();
          expect(background, `${bg} is not defined in ${mode}`).toBeDefined();

          const ratio = contrast(foreground, background);
          expect(
            ratio,
            `${fg} (${foreground}) on ${bg} (${background}) in ${mode} is ${ratio.toFixed(2)}:1`,
          ).toBeGreaterThanOrEqual(AA_NORMAL);
        });
      }
    });
  }

  it("gives every colour token a deliberate dark-mode value", () => {
    // A token that keeps its light value in dark mode may be correct — the
    // spacing and radius tokens are — but for a COLOUR it is usually an
    // oversight, and it is precisely the oversight that broke the button.
    // Anything genuinely mode-independent goes in the allow-list, with a
    // reason, rather than passing silently.
    const MODE_INDEPENDENT = new Set<string>([]);

    const inherited = Object.keys(light).filter(
      (token) => !(token in darkOverrides) && !MODE_INDEPENDENT.has(token),
    );

    expect(
      inherited,
      `these colour tokens silently inherit their light value in dark mode: ${inherited.join(", ")}`,
    ).toEqual([]);
  });
});
