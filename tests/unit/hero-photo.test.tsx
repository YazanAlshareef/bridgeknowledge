import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CreditsView } from "@/components/photo-credits/CreditsView";
import { HERO_PHOTO } from "@/lib/hero-photo";

import { colourTokens } from "./css-tokens";

/**
 * The homepage hero photograph (D-0070): the same licence discipline as the
 * city photographs, plus the proof that text on it can be read.
 */

const ALLOWED = /^(CC0|CC BY(-SA)? \d\.\d)$/;
const MAX_FILE = 250 * 1024;

describe("hero photo: licence, files and words", () => {
  it("is CC0, CC BY or CC BY-SA, with a source page on Commons", () => {
    expect(HERO_PHOTO.licence).toMatch(ALLOWED);
    expect(HERO_PHOTO.licence).not.toMatch(/NC|ND/);
    expect(HERO_PHOTO.sourceUrl).toMatch(
      /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/,
    );
    expect(HERO_PHOTO.licenceUrl).toMatch(/^https?:\/\//);
    expect(HERO_PHOTO.author.length).toBeGreaterThan(1);
    expect(HERO_PHOTO.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("has a 1920 and a 1280 self-hosted webp under the size cap, with sizes declared", () => {
    expect(HERO_PHOTO.files.map((f) => f.width)).toEqual([1280, 1920]);
    for (const f of HERO_PHOTO.files) {
      const path = join(process.cwd(), "public", f.file);
      expect(existsSync(path), path).toBe(true);
      const bytes = readFileSync(path);
      expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
      expect(statSync(path).size).toBeLessThanOrEqual(MAX_FILE);
      expect(f.height).toBeGreaterThan(0);
    }
  });

  it("has alt text and a label in both languages, Arabic without bare Latin letters", () => {
    for (const text of [HERO_PHOTO.alt, HERO_PHOTO.label]) {
      expect(text.en.length).toBeGreaterThan(10);
      expect(text.ar.length).toBeGreaterThan(10);
      expect(text.ar).not.toMatch(/[A-Za-z]/);
    }
    expect(HERO_PHOTO.label.en).toBe("Photo of London, UK");
  });

  it("marks its Arabic as awaiting a native read", () => {
    expect(HERO_PHOTO.arabicAwaitingNativeRead).toBe(true);
  });
});

describe("hero photo on the photo credits page", () => {
  it.each(["en", "ar"] as const)(
    "is listed with its licence in %s",
    (locale) => {
      const html = renderToStaticMarkup(<CreditsView locale={locale} />);
      expect(html).toContain(HERO_PHOTO.author);
      expect(html).toContain(HERO_PHOTO.licence);
      expect(html).toContain(HERO_PHOTO.licenceUrl);
      expect(html).toContain(HERO_PHOTO.sourceUrl.replace(/&/g, "&amp;"));
    },
  );
});

describe("the hero scrim keeps text readable on the brightest possible photo", () => {
  const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");
  const hero = readFileSync(
    join(process.cwd(), "src/components/home/Hero.tsx"),
    "utf-8",
  );

  const light = colourTokens(CSS.match(/:root\s*\{([\s\S]*?)\n\}/)![1]);
  const darkOverrides = colourTokens(
    CSS.match(
      /prefers-color-scheme:\s*dark\)[\s\S]*?:root\s*\{([\s\S]*?)\n\s*\}/,
    )![1],
  );
  const dark = { ...light, ...darkOverrides };

  // The scrim is `bg-hero-scrim ... opacity-N` on its own element: an sRGB alpha
  // blend, which is what this test computes.
  const opacity =
    Number(hero.match(/bg-hero-scrim[^"]*\bopacity-(\d+)/)?.[1]) / 100;

  const channel = (hex: string, i: number) =>
    parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const luminance = (hex: string) => {
    const [r, g, b] = [0, 1, 2].map((i) => {
      const c = channel(hex, i) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  /** The scrim over a pure white (brightest) photo pixel. */
  const overWhite = (scrim: string) =>
    `#${[0, 1, 2]
      .map((i) =>
        Math.round(opacity * channel(scrim, i) + (1 - opacity) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;

  it("Hero.tsx sets a scrim opacity the test can read", () => {
    expect(Number.isFinite(opacity) && opacity > 0 && opacity < 1).toBe(true);
  });

  for (const mode of ["light", "dark"] as const) {
    const tokens = mode === "light" ? light : dark;
    for (const text of ["--bk-band-ink", "--bk-band-muted"]) {
      it(`${mode}: ${text} on the scrim over pure white is at least 4.5:1`, () => {
        expect(tokens["--bk-hero-scrim"], "token missing").toBeDefined();
        const ratio = contrast(
          tokens[text],
          overWhite(tokens["--bk-hero-scrim"]),
        );
        expect(ratio, `${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it("exposes the scrim to Tailwind as bg-hero-scrim", () => {
    expect(CSS).toMatch(/--color-hero-scrim:\s*var\(--bk-hero-scrim\)/);
  });
});
