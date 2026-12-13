import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CityCard } from "@/components/ui/city-card";
import { CountryBanner } from "@/components/home/CountryBanner";
import { CITY_PHOTOS, type CityPhoto } from "@/lib/city-photos";
import { COUNTRY_PHOTOS, countryPhoto } from "@/lib/country-photos";

const ALLOWED = /^(CC0|CC BY(-SA)? \d\.\d)$/;
const MAX_FILE = 150 * 1024;
// 15 existing city photos plus 22 cities and 7 countries at <= 70 KB each.
const MAX_TOTAL = 4 * 1024 * 1024;

describe("city photos: licence, files and words", () => {
  const entries = [
    ...Object.entries(CITY_PHOTOS),
    ...Object.entries(COUNTRY_PHOTOS).map(
      ([c, p]) => [`country ${c}`, p] as const,
    ),
  ];

  it("has at least twelve cities", () => {
    expect(entries.length).toBeGreaterThanOrEqual(12);
  });

  for (const [slug, photo] of entries) {
    describe(slug, () => {
      it("is CC0, CC BY or CC BY-SA, with a source page on Commons", () => {
        expect(photo.licence).toMatch(ALLOWED);
        expect(photo.licence).not.toMatch(/NC|ND/);
        expect(photo.sourceUrl).toMatch(
          /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/,
        );
        expect(photo.licenceUrl).toMatch(/^https?:\/\//);
        expect(photo.author.length).toBeGreaterThan(1);
        expect(photo.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      });

      it("is a self-hosted webp under the size cap, with its size declared", () => {
        const path = join(process.cwd(), "public", photo.file);
        expect(existsSync(path), path).toBe(true);
        const bytes = readFileSync(path);
        expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
        expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
        expect(bytes.length).toBeLessThanOrEqual(MAX_FILE);
        expect(photo.width).toBeGreaterThan(0);
        expect(photo.height).toBeGreaterThan(0);
      });

      it("has alt text in both languages, Arabic without bare Latin letters", () => {
        expect(photo.alt.en.length).toBeGreaterThan(10);
        expect(photo.alt.ar.length).toBeGreaterThan(10);
        expect(photo.alt.ar).not.toMatch(/[A-Za-z]/);
      });
    });
  }

  it("keeps the repository's photo weight under 4 MB in total", () => {
    const total = entries.reduce(
      (n, [, p]) => n + statSync(join(process.cwd(), "public", p.file)).size,
      0,
    );
    expect(total).toBeLessThanOrEqual(MAX_TOTAL);
  });
});

describe("CityCard with and without a photo", () => {
  const render = (seed: string, locale: "en" | "ar" = "en") =>
    renderToStaticMarkup(
      <CityCard
        cityName="London"
        countryName="United Kingdom"
        locale={locale}
        seed={seed}
      />,
    );

  it("draws the photo, says it is a photo of the city and credits it on its face", () => {
    const html = render("london");
    expect(html).toContain('src="/photos/cities/london.webp"');
    expect(html).toContain('width="1200"');
    expect(html).toContain('alt=""');
    expect(html).toContain("Photo of the city by Diliff, CC BY-SA 3.0");
    expect(html).toContain("daylight");
    expect(html).not.toContain("Illustration");
  });

  it("credits and describes it in Arabic", () => {
    const html = render("london", "ar");
    expect(html).toContain("صورة للمدينة");
    expect(html).toContain("أفق مدينة لندن");
  });

  it("isolates the Latin author and licence in <bdi> in the Arabic credit, so the comma stays put", () => {
    const html = render("brighton", "ar");
    expect(html).toMatch(/<bdi[^>]*>Arild Vågen<\/bdi>،/);
    expect(html).toMatch(/<bdi[^>]*>CC BY-SA 4\.0<\/bdi>/);
    // The licence is not split across two lines; the markup, not a control
    // character, does the isolating.
    expect(html).not.toMatch(/[\u2066-\u2069]/);
  });

  it("leaves the English credit as plain text", () => {
    const html = render("brighton");
    expect(html).toContain("Photo of the city by Arild Vågen, CC BY-SA 4.0");
    expect(html).not.toContain("<bdi");
  });

  it("keeps the illustration for a city with no photo", () => {
    const html = render("hamilton");
    expect(html).not.toContain("<img");
    expect(html).toContain("Illustration");
  });
});

describe("CountryBanner with and without a photo", () => {
  const photo: CityPhoto = {
    file: "/photos/countries/xx.webp",
    width: 960,
    height: 540,
    author: "A Photographer",
    licence: "CC BY 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Example.jpg",
    retrieved: "2026-12-06",
    alt: { en: "A calm coast in daylight", ar: "ساحل هادئ في وضح النهار" },
  };

  it("renders nothing for a country with no photograph", () => {
    expect(countryPhoto("zz")).toBeUndefined();
    const html = renderToStaticMarkup(
      <CountryBanner code="zz" countryName="Nowhere" locale="en" />,
    );
    expect(html).toBe("");
  });

  it("shows the photo lazily with alt text and a credit line", () => {
    const html = renderToStaticMarkup(
      <CountryBanner
        code="xx"
        countryName="Examplia"
        locale="en"
        photo={photo}
      />,
    );
    expect(html).toContain('src="/photos/countries/xx.webp"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('width="960"');
    expect(html).toContain('alt="A calm coast in daylight"');
    expect(html).toContain("Photo of Examplia by A Photographer, CC BY 4.0");
  });

  it("isolates the Latin names in the Arabic credit", () => {
    const html = renderToStaticMarkup(
      <CountryBanner
        code="xx"
        countryName="إكسامبليا"
        locale="ar"
        photo={photo}
      />,
    );
    expect(html).toContain("ساحل هادئ");
    expect(html).toContain("\u2066A Photographer\u2069");
  });
});
