import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * The legacy token aliases (D-0032) are gone: `--color-primary`,
 * `--radius-token` and the rest no longer exist, so a utility that names one
 * compiles to NOTHING. Tailwind emits no rule and no error, and the element
 * quietly loses its colour or radius. This scan fails the build first.
 *
 * It reads every file under `src/`, comments included. A comment that quotes
 * a dead name is how the name gets copied back in, so none is exempt. Quote it
 * in `docs/` instead (Tailwind does not scan that, see globals.css).
 */
const ROOT = join(__dirname, "..", "..");

const COLOUR =
  "primary(?:-hover|-subtle)?|surface-muted|surface-raised|ink-inverted";
const COLOUR_UTILITY =
  "bg|text|border|ring|ring-offset|outline|fill|stroke|divide|from|via|to|decoration|accent|caret|shadow|placeholder";

/** Each entry is one way a removed alias can still be written. */
const LEGACY: Array<[string, RegExp]> = [
  [
    "colour utility on a removed token (bg-primary, text-ink-inverted, ...)",
    new RegExp(`(?<![\\w-])(?:${COLOUR_UTILITY})-(?:${COLOUR})(?![\\w-])`),
  ],
  [
    "border-border-subtle / divide-border-subtle",
    /(?<![\w-])(?:border|divide|outline|ring)-border-subtle(?![\w-])/,
  ],
  [
    "rounded-token / rounded-token-lg (any side)",
    /(?<![\w-])rounded(?:-(?:t|b|s|e|l|r|ss|se|es|ee|tl|tr|bl|br))?-token(?:-lg)?(?![\w-])/,
  ],
  [
    "custom property --color-primary, --color-surface-muted, ...",
    new RegExp(`--color-(?:${COLOUR}|border-subtle)(?![\\w-])`),
  ],
  [
    "custom property --radius-token / --radius-token-lg",
    /--radius-token(?:-lg)?(?![\w-])/,
  ],
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Text files only: fonts, images and the like are not scanned. */
const TEXT = /\.(ts|tsx|css|mjs|js|json|md|mdx|svg|html)$/;
const files = walk(join(ROOT, "src")).filter((f) => TEXT.test(f));

describe("no legacy token alias is used or defined (D-0032)", () => {
  it("finds the files it is meant to scan", () => {
    expect(files.length).toBeGreaterThan(50);
    expect(files.some((f) => f.endsWith("src/app/globals.css"))).toBe(true);
    expect(files.some((f) => f.endsWith("src/components/ui/button.tsx"))).toBe(
      true,
    );
  });

  it("recognises every spelling it exists to catch", () => {
    const samples = [
      "bg-primary",
      "hover:bg-primary-hover",
      "bg-primary-subtle/50",
      "text-primary",
      "border-primary",
      "ring-primary",
      "bg-surface-muted",
      "bg-surface-raised",
      "text-ink-inverted",
      "border-border-subtle",
      "divide-border-subtle",
      "rounded-token",
      "rounded-token-lg",
      "rounded-t-token",
      "--color-primary: var(--bk-accent);",
      "var(--color-surface-muted)",
      "--radius-token-lg: 12px;",
    ];
    for (const sample of samples) {
      expect(
        LEGACY.some(([, pattern]) => pattern.test(sample)),
        `${sample} should be caught`,
      ).toBe(true);
    }
  });

  it("does not flag the names that replaced them", () => {
    const fine = [
      "bg-accent",
      "bg-accent-subtle",
      "text-accent-ink",
      "bg-surface",
      "bg-surface-sunken",
      "border-line",
      "rounded-control",
      "rounded-card",
      'buttonClassName("primary")',
      'variant: "primary"',
      "aria-label={copy.primaryNav}",
      "--color-accent-hover",
    ];
    for (const sample of fine) {
      for (const [label, pattern] of LEGACY) {
        expect(pattern.test(sample), `${sample} matched: ${label}`).toBe(false);
      }
    }
  });

  it.each(files.map((f) => [f.slice(ROOT.length + 1), f]))(
    "%s names none",
    (_name, file) => {
      const source = readFileSync(file, "utf8");
      const found = LEGACY.filter(([, pattern]) => pattern.test(source)).map(
        ([label]) => label,
      );
      expect(found, `legacy alias in ${_name}`).toEqual([]);
    },
  );
});
