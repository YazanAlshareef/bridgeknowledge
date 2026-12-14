import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Hero } from "@/components/home/Hero";
import {
  MAGNET_MAX_PX,
  magnetAllowed,
  magnetOffset,
} from "@/components/home/magnet";

/**
 * The dependency-free visual pass on the home page (D-0080): grain, one
 * line-draw accent, one magnetic button. Each is an enhancement, so what is
 * proved here is the failure it must not cause: with reduced motion or without
 * script the page is the plain page, and nothing was added to package.json.
 */

const ROOT = process.cwd();
const read = (path: string) => readFileSync(join(ROOT, path), "utf-8");
const CSS = read("src/app/globals.css");

const catalogue = { countries: [], courseTypes: [], currencies: [] } as never;
const html = (locale: "en" | "ar") =>
  renderToStaticMarkup(<Hero locale={locale} catalogue={catalogue} />);

/** Every `@media (...no-preference) {` block, brace-matched. */
function motionBlocks(css: string): string[] {
  const out: string[] = [];
  const start = /@media \(prefers-reduced-motion: no-preference\) \{/g;
  let match: RegExpExecArray | null;
  while ((match = start.exec(css))) {
    let depth = 1;
    let i = match.index + match[0].length;
    const from = i;
    for (; i < css.length && depth > 0; i += 1) {
      if (css[i] === "{") depth += 1;
      if (css[i] === "}") depth -= 1;
    }
    out.push(css.slice(from, i));
  }
  return out;
}
const withoutMotion = (css: string) =>
  motionBlocks(css).reduce((rest, block) => rest.replace(block, ""), css);

describe("no new dependency", () => {
  // The names on origin/main when D-0080 was written. A new entry here needs
  // its own decision record first (D-0080).
  const KNOWN = [
    "@axe-core/playwright",
    "@fontsource/ibm-plex-sans",
    "@fontsource/ibm-plex-sans-arabic",
    "@playwright/test",
    "@tailwindcss/postcss",
    "@types/node",
    "@types/react",
    "@types/react-dom",
    "@vitest/coverage-v8",
    "dotenv",
    "drizzle-kit",
    "drizzle-orm",
    "eslint",
    "eslint-config-next",
    "eslint-config-prettier",
    "next",
    "postgres",
    "prettier",
    "prettier-plugin-tailwindcss",
    "react",
    "react-dom",
    "tailwindcss",
    "tsx",
    "typescript",
    "vitest",
    "zod",
  ];
  it("package.json holds no package that D-0080 has not seen", () => {
    const pkg = JSON.parse(read("package.json")) as Record<
      string,
      Record<string, string> | undefined
    >;
    const names = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...Object.keys(pkg.optionalDependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ].sort();
    expect(names).toEqual([...KNOWN].sort());
  });

  it("no motion library is imported anywhere in src", () => {
    const files = [
      "src/components/home/MagneticSlot.tsx",
      "src/components/visual/MaskedHeading.tsx",
      "src/components/home/Hero.tsx",
    ];
    for (const file of files) {
      expect(read(file)).not.toMatch(
        /from\s+["'](gsap|motion|framer-motion|lenis|lottie|@rive|three)/,
      );
    }
  });
});

describe("the grain", () => {
  it("is on the hero band, under the text, and its opacity is a token", () => {
    expect(html("en")).toContain("bk-grain");
    const rule = CSS.match(/\.bk-grain::after\s*\{([^}]*)\}/)![1];
    expect(rule).toMatch(/opacity:\s*var\(--bk-grain-opacity\)/);
    expect(rule).toMatch(/z-index:\s*-5/);
    expect(rule).toMatch(/pointer-events:\s*none/);
    const opacity = Number(CSS.match(/--bk-grain-opacity:\s*([\d.]+)/)![1]);
    expect(opacity).toBeGreaterThanOrEqual(0.04);
    expect(opacity).toBeLessThanOrEqual(0.06);
  });

  it("is static: it has no animation or transition", () => {
    const rule = CSS.match(/\.bk-grain::after\s*\{([^}]*)\}/)![1];
    expect(rule).not.toMatch(/animation|transition/);
  });

  it("is dropped in forced-colours mode", () => {
    expect(CSS).toMatch(
      /@media \(forced-colors: active\)\s*\{\s*\.bk-grain::after\s*\{\s*display:\s*none/,
    );
  });

  // The grain lightens the ground by at most its opacity of white. Text sits
  // above it, so this is the whole effect, and the worst ground is the
  // brightest photo pixel under the scrim (tests/unit/hero-photo.test.tsx).
  const channel = (hex: string, i: number) =>
    parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: number[], b: number[]) => {
    const [x, y] = [luminance(a), luminance(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const rgb = (hex: string) => [0, 1, 2].map((i) => channel(hex, i));
  const mix = (over: number[], under: number[], alpha: number) =>
    over.map((v, i) => alpha * v + (1 - alpha) * under[i]);
  const grainOpacity = Number(CSS.match(/--bk-grain-opacity:\s*([\d.]+)/)![1]);
  const scrimOpacity =
    Number(
      read("src/components/home/Hero.tsx").match(
        /bg-hero-scrim[^"]*\bopacity-(\d+)/,
      )![1],
    ) / 100;

  const root = CSS.match(/:root\s*\{([\s\S]*?)\n\}/)![1];
  const dark = CSS.match(
    /prefers-color-scheme:\s*dark\)[\s\S]*?:root\s*\{([\s\S]*?)\n\s*\}/,
  )![1];
  const token = (block: string, name: string) =>
    block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];

  for (const [mode, overrides] of [
    ["light", ""],
    ["dark", dark],
  ] as const) {
    const get = (name: string) =>
      (overrides && token(overrides, name)) || token(root, name)!;
    const white = [255, 255, 255];

    it(`${mode}: band ink and muted keep 4.5:1 on the plain band with grain`, () => {
      const ground = mix(white, rgb(get("--bk-band")), grainOpacity);
      for (const text of ["--bk-band-ink", "--bk-band-muted"]) {
        const value = ratio(rgb(get(text)), ground);
        expect(value, `${text} ${value.toFixed(2)}:1`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    });

    it(`${mode}: band ink and muted keep 4.5:1 on the brightest photo pixel with scrim and grain`, () => {
      const scrimmed = mix(rgb(get("--bk-hero-scrim")), white, scrimOpacity);
      const ground = mix(white, scrimmed, grainOpacity);
      for (const text of ["--bk-band-ink", "--bk-band-muted"]) {
        const value = ratio(rgb(get(text)), ground);
        expect(value, `${text} ${value.toFixed(2)}:1`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    });
  }
});

describe("the accent line", () => {
  it.each(["en", "ar"] as const)(
    "is in the server markup in %s, decorative, with no text of its own",
    (locale) => {
      const out = html(locale);
      const svg = out.match(/<svg[^>]*bk-accent-line[^>]*>[\s\S]*?<\/svg>/)![0];
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).toContain('focusable="false"');
      expect(svg).not.toMatch(/<text|<title/);
      // Exactly one, on one word.
      expect(out.match(/bk-accent-line/g)).toHaveLength(1);
    },
  );

  it("is hidden only inside the no-preference block and only under script's class", () => {
    const hidden = CSS.match(
      /\.bk-mask-ready \.bk-accent-line\s*\{([^}]*)\}/,
    )![1];
    expect(hidden).toMatch(/scale:\s*0 1/);
    expect(hidden).toMatch(/opacity:\s*0/);
    expect(motionBlocks(CSS).join("\n")).toContain(
      ".bk-mask-ready .bk-accent-line",
    );
    // Outside that block the line has no hidden state at all: reduced motion
    // and no script (which never adds `bk-mask-ready`) both see it drawn.
    const outside = withoutMotion(CSS);
    expect(outside).not.toContain(".bk-mask-ready .bk-accent-line");
    expect(outside).not.toMatch(/\.bk-accent-line\s*\{[^}]*(scale|opacity)/);
  });

  it("animates scale and opacity only, from tokens", () => {
    const shown = CSS.match(/\.bk-mask-in \.bk-accent-line\s*\{([^}]*)\}/)![1];
    expect(shown).toMatch(/transition:\s*scale var\(--bk-duration-slow\)/);
    expect(shown).toContain("opacity var(--bk-duration-slow)");
    expect(shown).not.toMatch(/stroke-dash|\d+ms/);
  });

  it("grows from the reading-start side in both directions", () => {
    expect(CSS).toMatch(/\.bk-accent-line\s*\{[^}]*transform-origin:\s*0 50%/);
    expect(CSS).toMatch(
      /:dir\(rtl\) \.bk-accent-line\s*\{[^}]*transform-origin:\s*100% 50%/,
    );
  });

  it("is positioned with logical properties", () => {
    const rule = CSS.match(/^\.bk-accent-line\s*\{([^}]*)\}/m)![1];
    expect(rule).toMatch(/inset-inline/);
    expect(rule).toMatch(/inset-block-end/);
    expect(rule).not.toMatch(/\b(left|right|top|bottom|width|height)\s*:/);
  });
});

describe("the magnetic button", () => {
  const box = { left: 100, top: 100, width: 200, height: 40 };

  it("moves toward the pointer by at most 4px on each axis", () => {
    expect(MAGNET_MAX_PX).toBe(4);
    expect(magnetOffset(box, { x: 100000, y: 100000 })).toEqual({ x: 4, y: 4 });
    expect(magnetOffset(box, { x: -100000, y: -100000 })).toEqual({
      x: -4,
      y: -4,
    });
    expect(magnetOffset(box, { x: 200, y: 120 })).toEqual({ x: 0, y: 0 });
    const half = magnetOffset(box, { x: 250, y: 120 });
    expect(half.x).toBe(2);
  });

  it("does nothing for a box with no size", () => {
    expect(
      magnetOffset({ left: 0, top: 0, width: 0, height: 0 }, { x: 5, y: 5 }),
    ).toEqual({ x: 0, y: 0 });
  });

  it("is allowed only for hover, fine pointer and no reduced-motion preference", () => {
    const all = () => ({ matches: true });
    expect(magnetAllowed(all)).toBe(true);
    for (const missing of [
      "(hover: hover)",
      "(pointer: fine)",
      "(prefers-reduced-motion: no-preference)",
    ]) {
      expect(
        magnetAllowed((query) => ({ matches: query !== missing })),
        missing,
      ).toBe(false);
    }
  });

  it("leaves the button, its name and its type alone in the server markup", () => {
    const out = html("en");
    const slot = out.match(/<div class="bk-magnet[^"]*">([\s\S]*?)<\/div>/)![1];
    expect(slot).toMatch(/<button[^>]*type="submit"/);
    expect(slot).not.toMatch(/aria-label|tabindex|style=/);
    expect(slot).toContain("Search");
  });

  it("is a no-op without script and under reduced motion: translate lives only in the no-preference block", () => {
    const outside = withoutMotion(CSS).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(outside).not.toContain("bk-magnet");
    expect(motionBlocks(CSS).join("\n")).toMatch(
      /\.bk-magnet > \*\s*\{[^}]*translate:\s*var\(--bk-mx, 0\) var\(--bk-my, 0\)/,
    );
  });

  it("transitions both translate and scale, so the button's press easing is not cut off", () => {
    const rule = motionBlocks(CSS)
      .join("\n")
      .match(/\.bk-magnet > \*\s*\{([^}]*)\}/)![1];
    const transition = rule.match(/transition:\s*([^;]*);/)![1];
    expect(transition).toMatch(
      /translate var\(--bk-duration-fast\) var\(--bk-ease-standard\)/,
    );
    expect(transition).toMatch(
      /scale var\(--bk-duration-fast\) var\(--bk-ease-standard\)/,
    );
  });

  it("the slot handles no click or key", () => {
    const source = read("src/components/home/MagneticSlot.tsx");
    expect(source).not.toMatch(/onClick|onKey|keydown|onFocus/);
    expect(source).not.toMatch(/addEventListener\("(click|key|focus)/);
  });
});
