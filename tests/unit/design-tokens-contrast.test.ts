import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { colourTokens } from "./css-tokens";

/**
 * Contrast and completeness checks on the design tokens.
 *
 * The label token on the primary colour (then `--bk-text-inverted`, now
 * `--bk-accent-ink`) was declared once in `:root` and never overridden for
 * dark mode, while the primary colour flipped to a bright teal there. White on
 * that teal is 1.86:1 — a primary button's label was very nearly invisible in
 * dark mode. Nothing caught it: the CSS is valid, the build passes, and no
 * component is wrong. Only measuring the pair finds it.
 *
 * So this file measures the pairs, in both modes, from the real stylesheet.
 */

const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");

function declarations(body: string): Record<string, string> {
  return colourTokens(body);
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
  if (hex.length !== 7) {
    throw new Error(
      `${hex} has an alpha channel; contrast cannot be measured without a known background. Use an opaque colour token.`,
    );
  }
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
  // Text on every surface it can sit on.
  ["--bk-ink", "--bk-paper"],
  ["--bk-ink", "--bk-surface"],
  ["--bk-ink", "--bk-surface-sunken"],
  ["--bk-ink", "--bk-accent-subtle"],
  ["--bk-ink-muted", "--bk-paper"],
  ["--bk-ink-muted", "--bk-surface"],
  ["--bk-ink-muted", "--bk-surface-sunken"],
  ["--bk-ink-muted", "--bk-accent-subtle"],
  // Links, selection and focus colour.
  ["--bk-accent", "--bk-paper"],
  ["--bk-accent", "--bk-surface"],
  ["--bk-accent", "--bk-surface-sunken"],
  ["--bk-accent", "--bk-accent-subtle"],
  ["--bk-accent-hover", "--bk-paper"],
  ["--bk-accent-hover", "--bk-surface"],
  // The pair that once broke: a button label on the accent colour.
  ["--bk-accent-ink", "--bk-accent"],
  ["--bk-accent-ink", "--bk-accent-hover"],
  // Ink bands are dark in both modes.
  ["--bk-band-ink", "--bk-band"],
  ["--bk-band-muted", "--bk-band"],
  ["--bk-band-accent", "--bk-band"],
  // Selected text (::selection): the page's selection, and on an ink band the
  // band's own (band text on the band accent). A selection sets both the fill
  // and the text colour, so these are the pairs a person reads while selecting.
  ["--bk-selection-ink", "--bk-selection"],
  ["--bk-band", "--bk-band-accent"],
  // Status: as text on the page, and as text on its own tinted background.
  ["--bk-ink", "--bk-success-subtle"],
  ["--bk-ink", "--bk-warning-subtle"],
  ["--bk-ink", "--bk-danger-subtle"],
  ["--bk-success", "--bk-paper"],
  ["--bk-success", "--bk-surface"],
  ["--bk-success", "--bk-success-subtle"],
  ["--bk-warning", "--bk-paper"],
  ["--bk-warning", "--bk-surface"],
  ["--bk-warning", "--bk-warning-subtle"],
  ["--bk-danger", "--bk-paper"],
  ["--bk-danger", "--bk-surface"],
  ["--bk-danger", "--bk-danger-subtle"],
];

/**
 * Non-text pairings: the focus ring and the boundary of a form control
 * (WCAG 1.4.11, 3:1). `--bk-focus` is `--bk-accent` everywhere except inside a
 * band, where it is `--bk-band-accent` (see the wiring test below), so the
 * ring is measured as those two colours on the surfaces they sit against.
 */
const NON_TEXT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  // Focus ring on every light-mode surface, and on the tinted selection fill.
  ["--bk-accent", "--bk-paper"],
  ["--bk-accent", "--bk-surface"],
  ["--bk-accent", "--bk-surface-sunken"],
  ["--bk-accent", "--bk-accent-subtle"],
  // ...and on the status fills an alert or a notice is drawn on, which can
  // hold a link or a button (W9: every surface a control can sit on).
  ["--bk-accent", "--bk-success-subtle"],
  ["--bk-accent", "--bk-warning-subtle"],
  ["--bk-accent", "--bk-danger-subtle"],
  // Focus ring on an ink band: accent on band is only 2.7:1 in light mode,
  // which is why the band has its own focus colour.
  ["--bk-band-accent", "--bk-band"],
  // A field's border is the only thing that says "type here". `line-strong`
  // stays decorative; `control-border` is the one that must be seen.
  ["--bk-control-border", "--bk-paper"],
  ["--bk-control-border", "--bk-surface"],
  ["--bk-control-border", "--bk-surface-sunken"],
];

/** WCAG 2.1 AA for body text. */
const AA_NORMAL = 4.5;
/** WCAG 2.1 non-text contrast (1.4.11). */
const AA_NON_TEXT = 3;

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

  for (const mode of ["light", "dark"] as const) {
    const tokens = mode === "light" ? light : dark;
    describe(`${mode} non-text`, () => {
      for (const [fg, bg] of NON_TEXT_PAIRS) {
        it(`${fg} on ${bg} meets 3:1`, () => {
          const foreground = tokens[fg];
          const background = tokens[bg];
          expect(foreground, `${fg} is not defined in ${mode}`).toBeDefined();
          expect(background, `${bg} is not defined in ${mode}`).toBeDefined();
          const ratio = contrast(foreground, background);
          expect(
            ratio,
            `${fg} (${foreground}) on ${bg} (${background}) in ${mode} is ${ratio.toFixed(2)}:1`,
          ).toBeGreaterThanOrEqual(AA_NON_TEXT);
        });
      }
    });
  }

  describe("an ink band reads as a shape on the page", () => {
    // "Dark in both modes" is not "darker than the page": in dark mode the page
    // itself is near-black, and a band at 1.04:1 against it vanished (the hero
    // merged with the header, the auth panel was a faint shadow). Decorative,
    // so not held to 3:1, but it must be seen.
    for (const mode of ["light", "dark"] as const) {
      const tokens = mode === "light" ? light : dark;
      it(`${mode}: band is at least 1.3:1 against paper and sunken`, () => {
        for (const surface of ["--bk-paper", "--bk-surface-sunken"]) {
          expect(
            contrast(tokens["--bk-band"], tokens[surface]),
          ).toBeGreaterThanOrEqual(1.3);
        }
      });
      it(`${mode}: band-line is at least 1.2:1 against band`, () => {
        expect(
          contrast(tokens["--bk-band-line"], tokens["--bk-band"]),
        ).toBeGreaterThanOrEqual(1.2);
      });
    }
  });

  describe("a selection can be seen", () => {
    // Selected text passes AA above; the highlight itself must also read as a
    // highlight against the page and a card, or a selection is invisible while
    // its text still passes. Decorative, so held to 1.3:1 like a band.
    for (const mode of ["light", "dark"] as const) {
      const tokens = mode === "light" ? light : dark;
      it(`${mode}: the selection fill is at least 1.3:1 against paper, surface and sunken`, () => {
        for (const surface of [
          "--bk-paper",
          "--bk-surface",
          "--bk-surface-sunken",
        ]) {
          expect(
            contrast(tokens["--bk-selection"], tokens[surface]),
            surface,
          ).toBeGreaterThanOrEqual(1.3);
        }
      });
      it(`${mode}: the band selection (band-accent) is at least 1.3:1 against the band`, () => {
        expect(
          contrast(tokens["--bk-band-accent"], tokens["--bk-band"]),
        ).toBeGreaterThanOrEqual(1.3);
      });
    }
  });

  describe("the value in a disabled field stays readable", () => {
    // A disabled field is dimmed with `opacity` on the whole control: the value
    // (ink on the sunken fill) is blended with whatever the page is behind it.
    // WCAG exempts disabled controls, but a value a person has to read (a
    // reference, a locked email) must stay legible, and at 60% it was 4.49:1 on
    // a white card in light mode (reviewer, Wave 1). Read the real class.
    const field = readFileSync(
      join(process.cwd(), "src/components/ui/field.ts"),
      "utf-8",
    );
    const opacity =
      Number(
        field.match(/FIELD_BASE_CLASS =\s*"[^"]*disabled:opacity-(\d+)/)![1],
      ) / 100;
    const blend = (hex: string, backdrop: string) => {
      const channel = (h: string, i: number) =>
        parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
      return `#${[0, 1, 2]
        .map((i) =>
          Math.round(
            opacity * channel(hex, i) + (1 - opacity) * channel(backdrop, i),
          )
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")}`;
    };
    for (const mode of ["light", "dark"] as const) {
      const tokens = mode === "light" ? light : dark;
      for (const surface of [
        "--bk-paper",
        "--bk-surface",
        "--bk-surface-sunken",
      ]) {
        it(`${mode}: ink on the sunken fill, dimmed, over ${surface}, is at least 5:1`, () => {
          const ratio = contrast(
            blend(tokens["--bk-ink"], tokens[surface]),
            blend(tokens["--bk-surface-sunken"], tokens[surface]),
          );
          // 4.5 is AA; the extra half leaves room for rounding and a different screen.
          expect(ratio, `${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(5);
        });
      }
    }

    it("the range field's wrapper dims by the same amount as every other field", () => {
      const range = readFileSync(
        join(process.cwd(), "src/components/ui/range-inputs.tsx"),
        "utf-8",
      );
      expect(range).toContain(`opacity-${Math.round(opacity * 100)}`);
    });
  });

  describe("dark surfaces stay distinguishable without their borders", () => {
    // A card has a hairline, but the hairline is decorative and 1.2:1; the
    // fill has to carry the card on its own at a glance. Measured in dark mode,
    // where the page is near-black and the steps are smallest (light mode is
    // white on warm paper, as designed).
    it("surface is at least 1.1:1 against paper, and sunken sits between them", () => {
      expect(
        contrast(dark["--bk-surface"], dark["--bk-paper"]),
      ).toBeGreaterThanOrEqual(1.1);
      expect(
        contrast(dark["--bk-surface-sunken"], dark["--bk-paper"]),
      ).toBeGreaterThanOrEqual(1.05);
      expect(
        contrast(dark["--bk-surface"], dark["--bk-surface-sunken"]),
      ).toBeGreaterThanOrEqual(1.05);
    });
  });

  describe("focus ring wiring", () => {
    // The pairs above measure accent and band-accent. These make sure the
    // stylesheet actually uses them that way: measuring a colour nothing
    // draws is worse than not measuring it.
    it("defaults --bk-focus to the accent", () => {
      expect(
        /:root\s*\{[^}]*--bk-focus:\s*var\(--bk-accent\)/.test(CSS),
        ":root must declare --bk-focus: var(--bk-accent)",
      ).toBe(true);
    });

    it("switches --bk-focus to band-accent inside a band", () => {
      const rule = CSS.match(
        /(\.bg-band,\s*\.bk-band,\s*\[data-band\])\s*\{([^}]*)\}/,
      );
      expect(rule, "no band scope rule found in globals.css").not.toBeNull();
      expect(rule![2]).toMatch(/--bk-focus:\s*var\(--bk-band-accent\)/);
    });

    it("resets --bk-focus to the accent on a light surface inside a band", () => {
      // The property inherits: without this, a Menu, Dialog or card that sits
      // inside a band draws its ring in band-accent (2.4:1 on white).
      const rule = CSS.match(
        /(\.bk-surface,\s*\[data-surface\])\s*\{([^}]*)\}/,
      );
      expect(rule, "no light-surface reset rule in globals.css").not.toBeNull();
      expect(rule![2]).toMatch(/--bk-focus:\s*var\(--bk-accent\)/);
    });

    it("draws the global focus ring with --bk-focus", () => {
      expect(
        /:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--bk-focus\)/.test(
          CSS,
        ),
        "the global :focus-visible rule must use var(--bk-focus)",
      ).toBe(true);
    });
  });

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

describe("palette C, Ink and oxblood (D-0077)", () => {
  it("light accent is oxblood with the measured contrast", () => {
    expect(light["--bk-accent"].toLowerCase()).toBe("#8f2d3a");
    expect(contrast(light["--bk-accent"], light["--bk-paper"])).toBeGreaterThan(
      7.4,
    );
    expect(
      contrast(light["--bk-accent-ink"], light["--bk-accent"]),
    ).toBeGreaterThan(8);
  });
  it("dark accent reaches 4.5:1 on every dark surface", () => {
    for (const s of ["--bk-paper", "--bk-surface", "--bk-surface-sunken"]) {
      expect(contrast(dark["--bk-accent"], dark[s])).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });
  it("the ink band is near-black and the teal is gone", () => {
    expect(light["--bk-band"].toLowerCase()).toBe("#1a1416");
    expect(CSS).not.toMatch(/--bk-grad-/);
    expect(CSS).not.toMatch(/#0b6b64|#0a2e2c/i);
  });
  for (const mode of ["light", "dark"] as const) {
    it(`${mode}: danger is visibly a different colour from the accent`, () => {
      const t = mode === "light" ? light : dark;
      const hue = (h: string) => {
        const [r, g, b] = [1, 3, 5].map(
          (i) => parseInt(h.slice(i, i + 2), 16) / 255,
        );
        const max = Math.max(r, g, b);
        const d = max - Math.min(r, g, b);
        const deg =
          max === r
            ? ((g - b) / d) * 60
            : max === g
              ? ((b - r) / d) * 60 + 120
              : ((r - g) / d) * 60 + 240;
        return (deg + 360) % 360;
      };
      const gap = Math.abs(hue(t["--bk-accent"]) - hue(t["--bk-danger"]));
      expect(Math.min(gap, 360 - gap)).toBeGreaterThanOrEqual(15);
    });
  }
});
