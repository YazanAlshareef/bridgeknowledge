import { describe, expect, it } from "vitest";

import { HOME_COPY } from "@/components/home/home-copy";
import type { Locale } from "@/lib/locale";
import { brandedTitle, siteMetadata } from "@/lib/site-metadata";

const LOCALES: Locale[] = ["en", "ar"];
const ARABIC_LETTER = /[ء-يٱ-ۓ]/;
// Compliance: no claim of verification, approval, ranking or guarantee, and no figures.
const CLAIMS =
  /verified|official|approved|guarantee|best|rank|\p{N}|موثق|رسمي|معتمد|مضمون|أفضل/iu;

const BASE = "https://example.test";
type Title = { default: string; template: string };

describe("site-wide metadata is in the active locale", () => {
  it.each(LOCALES)("keeps one title template and a brand (%s)", (locale) => {
    const meta = siteMetadata(locale, BASE);
    const title = meta.title as Title;
    expect(title.template).toBe(`%s · ${title.default}`);
    expect(meta.description?.trim()).toBeTruthy();
    expect(meta.openGraph).toMatchObject({ siteName: title.default });
    expect(String(meta.metadataBase)).toBe("https://example.test/");
  });

  it("writes the Arabic brand and description in Arabic", () => {
    const meta = siteMetadata("ar", BASE);
    expect((meta.title as Title).default).toBe("بريدج نولدج");
    expect(meta.description).toMatch(ARABIC_LETTER);
    expect(meta.description).not.toMatch(/[A-Za-z]/);
  });

  it("keeps the English brand in English", () => {
    expect((siteMetadata("en", BASE).title as Title).default).toBe(
      "Bridge Knowledge",
    );
  });

  it.each(LOCALES)("makes no claim in the description (%s)", (locale) => {
    expect(siteMetadata(locale, BASE).description).not.toMatch(CLAIMS);
  });
});

describe("the home page has its own descriptive title", () => {
  it.each(LOCALES)(
    "says what the site does, not just its name (%s)",
    (locale) => {
      const { metaTitle } = HOME_COPY[locale];
      expect(metaTitle.trim().length).toBeGreaterThan(15);
      expect(metaTitle).not.toMatch(/Bridge Knowledge|بريدج نولدج/);
      expect(metaTitle).not.toMatch(CLAIMS);
    },
  );

  it.each(LOCALES)(
    "brands the title with the template's own pattern (%s)",
    (locale) => {
      const { template, default: brand } = siteMetadata(locale, BASE)
        .title as Title;
      expect(brandedTitle(locale, "Page")).toBe(template.replace("%s", "Page"));
      expect(brandedTitle(locale, "Page").endsWith(brand)).toBe(true);
    },
  );

  it("is English in English and Arabic in Arabic", () => {
    expect(HOME_COPY.en.metaTitle).not.toMatch(ARABIC_LETTER);
    expect(HOME_COPY.ar.metaTitle).toMatch(ARABIC_LETTER);
    expect(HOME_COPY.ar.metaTitle).not.toMatch(/[A-Za-z]/);
  });
});
