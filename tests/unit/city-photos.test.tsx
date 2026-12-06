import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CityCard } from "@/components/ui/city-card";
import { CITY_PHOTOS } from "@/lib/city-photos";

const ALLOWED = /^(CC0|CC BY(-SA)? \d\.\d)$/;
const MAX_FILE = 150 * 1024;
const MAX_TOTAL = 2.5 * 1024 * 1024;

describe("city photos: licence, files and words", () => {
  const entries = Object.entries(CITY_PHOTOS);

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

  it("keeps the repository's photo weight under 2.5 MB in total", () => {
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
    const html = render("galway");
    expect(html).not.toContain("<img");
    expect(html).toContain("Illustration");
  });
});
