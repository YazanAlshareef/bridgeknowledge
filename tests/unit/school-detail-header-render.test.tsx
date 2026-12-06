import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { SchoolDetailHeader } from "@/components/discovery/SchoolDetailHeader";

import { bareSchool, course, schoolWith } from "./school-page-fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

/**
 * The detail header used to pick a single "tuition from" figure by reducing
 * over `priceAmountMinor` across every course, ignoring the currency. That is
 * the same comparison already removed from `SchoolCard` and `ComparisonTable`:
 * 20000 pence and 100000 halalas are not on the same scale, so the smaller
 * integer is not the cheaper course, and whichever currency loses the
 * comparison disappears from the page entirely.
 *
 * These tests assert the rendered markup, because the bug is invisible to the
 * type system: both fields exist and both are numbers.
 */

const header = (school = bareSchool, locale: "en" | "ar" = "en") =>
  renderToStaticMarkup(<SchoolDetailHeader school={school} locale={locale} />);

describe("SchoolDetailHeader prices", () => {
  it("shows every currency the school prices in, one line each", () => {
    // £200.00 and SAR 1,000.00. The old reduce compared 20000 < 100000 and
    // kept the GBP course, so the riyal price never reached the page.
    const html = header(
      schoolWith(
        [
          course({ slug: "gbp", priceAmountMinor: 20000 }),
          course({
            slug: "sar",
            priceAmountMinor: 100000,
            priceCurrency: "SAR",
          }),
        ],
        {
          prices: [
            { currency: "GBP", unit: "per_week", lowestPriceMinor: 20000 },
            { currency: "SAR", unit: "per_week", lowestPriceMinor: 100000 },
          ],
        },
      ),
    );

    expect(html).toContain("200.00");
    expect(html).toContain("1,000.00");
    // Two price lines, each its own block, each saying what it is per.
    expect(html.match(/\/ week/g)).toHaveLength(2);
  });

  it("shows the lowest price within each currency and not the dearer ones", () => {
    const html = header(
      schoolWith(
        [
          course({ slug: "gbp-hi", priceAmountMinor: 35000 }),
          course({ slug: "gbp-lo", priceAmountMinor: 18000 }),
        ],
        {
          prices: [
            { currency: "GBP", unit: "per_week", lowestPriceMinor: 18000 },
            { currency: "SAR", unit: "per_week", lowestPriceMinor: 45000 },
          ],
        },
      ),
    );

    expect(html).toContain("180.00");
    expect(html).toContain("450.00");
    expect(html).not.toContain("350.00");
  });

  it("labels each line from its own unit, never assuming a week", () => {
    const html = header(
      schoolWith([course()], {
        prices: [
          { currency: "GBP", unit: "per_week", lowestPriceMinor: 20000 },
          { currency: "GBP", unit: "per_course", lowestPriceMinor: 90000 },
        ],
      }),
    );

    expect(html).toMatch(/£200\.00<\/span> <span[^>]*>\/ week/);
    expect(html).toMatch(/£900\.00<\/span> <span[^>]*>per course/);
  });

  it("respects a three-decimal currency", () => {
    // A Kuwaiti dinar is 1000 fils. Rendering 250000 as 2,500.00 would be
    // wrong by a factor of ten.
    const html = header(
      schoolWith([course({ priceCurrency: "KWD" })], {
        prices: [
          { currency: "KWD", unit: "per_week", lowestPriceMinor: 250000 },
        ],
      }),
    );

    expect(html).toContain("250.000");
    expect(html).not.toContain("2,500.00");
  });

  it("claims no price and no facts when the school has no published course", () => {
    const html = header(bareSchool);

    expect(html).not.toMatch(/\d+\.\d{2}/);
    expect(html).not.toContain("Minimum level");
    expect(html).not.toContain("All levels");
  });
});

describe("SchoolDetailHeader facts", () => {
  const school = schoolWith([course()], {
    prices: [{ currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 }],
    lessonsPerWeek: { min: 15, max: 30 },
    weeks: { min: 2, max: 48 },
    minEntryLevel: "A2",
    ageRange: { min: 16, max: null },
  });

  it("shows the price, lessons, length, level and ages in one fact list", () => {
    const html = header(school);

    expect(html).toContain("<dl");
    expect(html).toContain("From");
    expect(html).toContain("£240.00");
    expect(html).toContain("Lessons a week");
    expect(html).toContain("15–30");
    expect(html).toContain("Course length");
    expect(html).toContain("2–48 weeks");
    expect(html).toContain("Minimum level");
    expect(html).toContain(">A2<");
    expect(html).toContain("Ages");
    expect(html).toContain("16+");
  });

  it("says All levels when the school sets no minimum, and drops ages when none", () => {
    const html = header({ ...school, minEntryLevel: null, ageRange: null });

    expect(html).toContain("All levels");
    expect(html).not.toContain("Ages");
    expect(html).not.toContain("null");
  });

  it("omits lessons a week when no course sets it, and an open-ended length reads 'N+ weeks'", () => {
    const html = header({
      ...school,
      lessonsPerWeek: null,
      weeks: { min: 4, max: null },
    });

    expect(html).not.toContain("Lessons a week");
    expect(html).toContain("4+ weeks");
  });

  it("is in Arabic with Arabic labels", () => {
    const html = header(school, "ar");

    expect(html).toContain("تبدأ من");
    expect(html).toContain("حصص أسبوعيًا");
    expect(html).toContain("مدة الدورة");
    expect(html).toContain("أقل مستوى");
    expect(html).toContain("/ أسبوع");
  });
});

describe("SchoolDetailHeader identity", () => {
  it("has one h1, the school's name, and a breadcrumb ending on it", () => {
    const html = header();

    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*><bdi>Page Test School<\/bdi><\/h1>/);
    expect(html).toContain("All schools");
    expect(html).toContain('href="/schools?country=xa"');
    expect(html).toContain('href="/schools?country=xa&amp;city=test-city"');
    expect(html).toMatch(
      /aria-current="page"[^>]*dir="auto"[^>]*>Page Test School<\/span>/,
    );
  });

  it("separates place and year with a middot line, not pills", () => {
    const html = header();

    expect(html).toContain("Test City");
    expect(html).toContain("Test Country");
    expect(html).toContain("Est. 2001");
    expect(html).not.toContain("rounded-full");
  });

  it("words accreditations as the school's own claim, never as verified", () => {
    const html = header({
      ...bareSchool,
      accreditations: ["British Council", "English UK"],
    });

    expect(html).toContain("Reported by the school:");
    expect(html).toContain("British Council");
    expect(html).not.toMatch(/verified|accredited by bridge/i);
  });

  it("omits the accreditation line when there are none", () => {
    expect(header()).not.toContain("Reported by the school");
  });

  it("is an ink band, with no photograph of its own", () => {
    const html = header({
      ...bareSchool,
      coverImageUrl: "https://example.test/cover.jpg",
      coverImageAlt: "Front of the school",
    });

    expect(html).toContain("bg-band");
    // Imagery is the page's gallery, below the tabs; the band stays type.
    expect(html).not.toContain("<img");
  });

  it("uses the Arabic place names in Arabic", () => {
    const html = header(bareSchool, "ar");

    expect(html).toContain("مدينة الاختبار");
    expect(html).toContain("بلد الاختبار");
    expect(html).toContain("تأسس عام 2001");
    expect(html).toContain("كل المعاهد");
  });
});

describe("SchoolDetailHeader own-website link", () => {
  const withSite = (websiteUrl: string | null) => ({
    ...bareSchool,
    websiteUrl,
  });

  it("links the school's own website near the name, in a new tab, with the note", () => {
    const html = header(withSite("https://school.example/"));

    expect(html).toContain("School&#x27;s own website");
    expect(html).toContain('href="https://school.example/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("(opens in a new tab)");
    // Inside the header, after the name.
    expect(html.indexOf("School&#x27;s own website")).toBeGreaterThan(
      html.indexOf("</h1>"),
    );
  });

  it("says the same in Arabic, with the Arabic new-tab note", () => {
    const html = header(withSite("https://school.example/"), "ar");

    expect(html).toContain("الموقع الخاص بالمعهد");
    expect(html).toContain("(يفتح في تبويب جديد)");
    expect(html).not.toContain("own website");
  });

  it("draws nothing when there is no address, or one that is not safe to link", () => {
    for (const url of [
      null,
      "javascript:alert(1)",
      "data:text/html,x",
      "https://user:pw@evil.test/",
      "not a url",
    ]) {
      const html = header(withSite(url));
      expect(html, String(url)).not.toContain("own website");
      expect(html, String(url)).not.toContain("_blank");
      expect(html, String(url)).not.toContain("javascript:");
    }
  });

  it("uses band colours, not the paper-surface link colour", () => {
    const html = header(withSite("https://school.example/"));
    const link = html.match(/<a[^>]*school\.example[^>]*>/)?.[0] ?? "";

    expect(link).toContain("text-band-ink");
    expect(link).not.toContain("text-accent");
  });
});
