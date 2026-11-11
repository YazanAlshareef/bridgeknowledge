import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { SchoolCard } from "@/components/discovery/SchoolCard";
import { PriceList } from "@/components/discovery/price-list";
import { ToastProvider } from "@/components/ui/toast";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

/**
 * Renders the card and reads the output.
 *
 * The bug this guards against passed `tsc`, ESLint, 58 unit tests and 46
 * integration tests: the service returned `prices` while the card read
 * `lowestPriceMinor`, so every card rendered an empty price with a green
 * build. Nothing that inspected types could see it, because each side was
 * correct against its own copy of the type. Only running the component shows
 * it.
 *
 * So these tests assert on the actual markup, and specifically that a real
 * amount appears in it.
 */

// The save heart is a client component that reads the router; there is none
// in a static render, and none is needed to check what it draws.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const school: SchoolSearchResult = {
  id: "00000000-0000-0000-0000-000000000001",
  slug: "render-test-school",
  name: "Render Test School",
  city: {
    id: "00000000-0000-0000-0000-000000000002",
    nameEn: "Test City",
    nameAr: "مدينة الاختبار",
    slug: "test-city",
  },
  country: {
    code: "xa",
    nameEn: "Test Country",
    nameAr: "بلد الاختبار",
    slug: "test-country",
  },
  summary: "A fixture school used to assert the card renders a price.",
  partnerStatus: "public_information",
  checkedOn: null,
  accreditations: [],
  yearFounded: 2001,
  prices: [{ currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 }],
  activeCourseCount: 3,
  coverImageUrl: null,
  coverImageAlt: null,
  courseTypes: ["general_english"],
  lessonsPerWeek: { min: 15, max: 20 },
  minEntryLevel: "A2",
  ageRange: { min: 16, max: null },
  weeks: { min: 2, max: null },
};

describe("SchoolCard rendering", () => {
  it("renders a formatted price per week, not an empty slot", () => {
    const html = renderToStaticMarkup(<SchoolCard school={school} />);

    // 24000 pence is £240.00. Both the digits and the currency must survive
    // the journey from the service shape to the screen.
    expect(html).toContain("240.00");
    expect(html).toMatch(/£|GBP/);
    expect(html).toContain("/ week");
    expect(html).toContain("From");

    // The raw minor-unit integer must never reach the page. "24000" on a
    // price line means someone rendered the stored value directly.
    expect(html).not.toContain(">24000<");
  });

  describe("price units", () => {
    const priced = (prices: SchoolSearchResult["prices"]) =>
      renderToStaticMarkup(<SchoolCard school={{ ...school, prices }} />);

    it("says / week only for a weekly price", () => {
      const html = priced([
        { currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 },
      ]);
      expect(html).toContain("/ week");
    });

    it("shows a ladder as a range, not the list price as if exact (Cork: 195 to 295 / week)", () => {
      const entry = {
        currency: "EUR",
        unit: "per_week",
        lowestPriceMinor: 29500,
        basis: "from",
        tierRange: { minMinor: 19500, maxMinor: 29500 },
      } as const;
      const en = priced([entry]);
      expect(en).toMatch(/195\.00[^]*? to [^]*?295\.00[^]*?\/ week/);
      const ar = renderToStaticMarkup(
        <SchoolCard school={{ ...school, prices: [entry] }} locale="ar" />,
      );
      expect(ar).toContain("إلى");
      expect(ar).toContain("/ أسبوع");
      expect(ar).toMatch(/195/);
      expect(ar).not.toMatch(/[\u0660-\u0669]/);
    });

    it("says what a package or a nightly price is per, never a week", () => {
      const course = priced([
        { currency: "GBP", unit: "per_course", lowestPriceMinor: 110000 },
      ]);
      expect(course).toContain("per course");
      expect(course).not.toContain("/ week");

      const night = priced([
        { currency: "GBP", unit: "per_night", lowestPriceMinor: 9000 },
      ]);
      expect(night).toContain("per night");
      expect(night).not.toContain("/ week");
    });

    it("shows a weekly price and a package as two lines, each with its own unit", () => {
      const html = priced([
        { currency: "GBP", unit: "per_week", lowestPriceMinor: 40000 },
        { currency: "GBP", unit: "per_course", lowestPriceMinor: 10000 },
      ]);
      expect(html).toMatch(/400\.00[^]*?\/ week/);
      expect(html).toMatch(/100\.00[^]*?per course/);
      expect(
        html.match(/<p><span class="text-ink tabular-nums text-lg">/g),
      ).toHaveLength(2);
    });

    it("is in Arabic too", () => {
      const html = renderToStaticMarkup(
        <SchoolCard
          school={{
            ...school,
            prices: [
              { currency: "GBP", unit: "per_course", lowestPriceMinor: 110000 },
              { currency: "SAR", unit: "per_week", lowestPriceMinor: 90000 },
            ],
          }}
          locale="ar"
        />,
      );
      expect(html).toContain("/ دورة");
      expect(html).toContain("/ أسبوع");
    });
  });

  it("keeps a price in tabular figures so a column of them lines up", () => {
    const html = renderToStaticMarkup(<SchoolCard school={school} />);
    expect(html).toMatch(
      /class="[^"]*tabular-nums[^"]*"[^>]*><span[^>]*>[^<]*240\.00/,
    );
  });

  it("renders one line per currency when a school prices in two", () => {
    // A London centre with a riyal-priced summer intake. There is no exchange
    // rate in this system, so both amounts must appear, each on its own line:
    // collapsing them to a single "lowest" would silently pick a winner
    // across currencies.
    const dualCurrency: SchoolSearchResult = {
      ...school,
      prices: [
        { currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 },
        { currency: "SAR", unit: "per_week", lowestPriceMinor: 111100 },
      ],
    };

    const html = renderToStaticMarkup(<SchoolCard school={dualCurrency} />);

    expect(html).toContain("240.00");
    expect(html).toContain("1,111.00");
    // Two price paragraphs, one per currency, and nothing summed or compared.
    const lines = html.match(
      /<p><span class="text-ink tabular-nums text-lg">/g,
    );
    expect(lines).toHaveLength(2);
    expect(html).not.toMatch(/1,351|135,100|1351/);
  });

  it("respects the currency's own decimal exponent", () => {
    // A Kuwaiti dinar is 1000 fils, not 100. If this renders as 250.00 the
    // amount is wrong by a factor of ten: the kind of error a family notices
    // at the bank, not on the page.
    const kuwaiti: SchoolSearchResult = {
      ...school,
      prices: [{ currency: "KWD", unit: "per_week", lowestPriceMinor: 250000 }],
    };

    const html = renderToStaticMarkup(<SchoolCard school={kuwaiti} />);

    expect(html).toContain("250.000");
    expect(html).not.toContain("2,500.00");
  });

  it("says Price on request, not a free school, when there is no price", () => {
    const html = renderToStaticMarkup(
      <SchoolCard school={{ ...school, prices: [] }} />,
    );
    expect(html).toContain("Price on request");
    expect(html).not.toContain("/ week");
  });

  it("shows the facts the service computed", () => {
    const html = renderToStaticMarkup(<SchoolCard school={school} />);
    expect(html).toContain("Lessons a week");
    expect(html).toContain("15–20");
    expect(html).toContain("2+ weeks"); // open-ended
    expect(html).toContain("Minimum level");
    expect(html).toContain(">A2<");
    expect(html).toContain("16+");
    expect(html).toContain("General English");
    expect(html).toContain("Est. 2001");
  });

  it("says All levels when no published course sets a minimum", () => {
    const html = renderToStaticMarkup(
      <SchoolCard school={{ ...school, minEntryLevel: null }} />,
    );
    expect(html).toContain("All levels");
    expect(html).not.toContain(">null<");
  });

  it("drops a fact the school does not publish instead of printing null", () => {
    const html = renderToStaticMarkup(
      <SchoolCard
        school={{
          ...school,
          lessonsPerWeek: null,
          ageRange: null,
          yearFounded: null,
        }}
      />,
    );
    expect(html).not.toContain("Lessons a week");
    expect(html).not.toContain(">Ages<");
    expect(html).not.toContain("Est.");
    expect(html).not.toMatch(/null|undefined|NaN/);
  });

  it("collapses equal and bounded ranges", () => {
    const html = renderToStaticMarkup(
      <SchoolCard
        school={{
          ...school,
          lessonsPerWeek: { min: 20, max: 20 },
          weeks: { min: 4, max: 12 },
          ageRange: { min: 8, max: 17 },
        }}
      />,
    );
    expect(html).toContain(">20<");
    expect(html).toContain("4–12 weeks");
    expect(html).toContain("8–17");
  });

  it("caps the course-type badges and counts the rest", () => {
    const html = renderToStaticMarkup(
      <SchoolCard
        school={{
          ...school,
          courseTypes: [
            "general_english",
            "intensive_english",
            "business_english",
            "ielts_preparation",
            "toefl_preparation",
          ],
        }}
      />,
    );
    expect(html).toContain("General English");
    expect(html).toContain("Business English");
    expect(html).not.toContain("TOEFL Preparation");
    expect(html).toContain("+2 more");
  });

  describe("accreditations", () => {
    it("are worded as the school's own claim, never as verified", () => {
      const html = renderToStaticMarkup(
        <SchoolCard
          school={{
            ...school,
            accreditations: ["British Council", "English UK"],
          }}
        />,
      );
      expect(html).toContain("Reported by the school:");
      expect(html).toMatch(/<bdi[^>]*>British Council<\/bdi>/);
      expect(html).toMatch(/<bdi[^>]*>English UK<\/bdi>/);
      expect(html).not.toMatch(/verified|✓|✔|approved|official/i);
    });

    it("are in Arabic too, still not claimed as verified", () => {
      const html = renderToStaticMarkup(
        <SchoolCard
          school={{ ...school, accreditations: ["British Council"] }}
          locale="ar"
        />,
      );
      expect(html).toContain("الاعتمادات حسب ما يذكره المعهد:");
      expect(html).not.toMatch(/موثّق|موثق|معتمد من بريدج|تم التحقق/);
    });

    it("draw nothing when the school lists none", () => {
      const html = renderToStaticMarkup(<SchoolCard school={school} />);
      expect(html).not.toContain("Reported by the school");
    });
  });

  it("is one link: the school's name, stretched over the card", () => {
    const html = renderToStaticMarkup(<SchoolCard school={school} />);
    const links = html.match(/<a\b[^>]*>/g) ?? [];
    expect(links).toHaveLength(1);
    expect(links[0]).toContain('href="/schools/render-test-school"');
    expect(links[0]).toContain("after:absolute");
    expect(links[0]).toContain("after:inset-0");
    expect(html).toContain("<bdi>Render Test School</bdi>");
  });

  describe("what a person can select and copy", () => {
    /** True when `needle` sits inside a `<tag>` whose class list has `select-text`. */
    function selectable(html: string, tag: string, needle: string): boolean {
      return new RegExp(
        `<${tag}\\b[^>]*class="[^"]*\\bselect-text\\b[^"]*"[^>]*>(?:(?!</${tag}>)[\\s\\S])*${needle}`,
      ).test(html);
    }

    const html = renderToStaticMarkup(
      <SchoolCard
        school={{ ...school, accreditations: ["British Council"] }}
      />,
    );

    it("keeps the city, summary, facts, accreditations and price above the link, as text", () => {
      expect(selectable(html, "p", "Test City")).toBe(true);
      expect(selectable(html, "p", "A fixture school used")).toBe(true);
      expect(selectable(html, "p", "British Council")).toBe(true);
      expect(selectable(html, "div", "240\\.00")).toBe(true);
      expect(selectable(html, "dd", "15")).toBe(true);
      expect(selectable(html, "dt", "")).toBe(true);
    });

    it("raises each of them above the stretched link, with a text cursor", () => {
      const raised = html.match(/class="[^"]*\bselect-text\b[^"]*"/g) ?? [];
      expect(raised.length).toBeGreaterThanOrEqual(6);
      for (const attribute of raised) {
        expect(attribute).toContain("z-10");
        expect(attribute).toContain("relative");
        expect(attribute).toContain("cursor-text");
      }
    });

    it("does not raise the school's name, the course types or the picture: they stay the link", () => {
      expect(selectable(html, "h3", "Render Test School")).toBe(false);
      expect(selectable(html, "li", "General English")).toBe(false);
    });

    it("still has exactly one link and one overlay", () => {
      expect(html.match(/<a\b/g)).toHaveLength(1);
      expect(html.match(/after:inset-0/g)).toHaveLength(1);
    });
  });

  it("uses a labelled illustration of the city when there is no photograph", () => {
    const html = renderToStaticMarkup(<SchoolCard school={school} />);
    expect(html).toContain(
      'aria-label="Illustration: Test City, Test Country"',
    );
  });

  it("counts nothing it was not given: no fabricated rating or review", () => {
    const html = renderToStaticMarkup(<SchoolCard school={school} />);
    expect(html).not.toMatch(/rating|review|★|stars?\b/i);
  });

  it("isolates English listing text in Arabic and mirrors with logical properties", () => {
    const html = renderToStaticMarkup(
      <SchoolCard school={school} locale="ar" />,
    );

    expect(html).toContain('dir="rtl"');
    expect(html).toContain("حصص أسبوعيًا");
    // A range reads "from X to Y" in Arabic, as the lengths and ages do: a dash
    // shows as "30–20" in a right-to-left line.
    expect(html).toContain("من 15 إلى 20");
    expect(html).not.toContain("15–20");
    expect(html).toContain("تأسس عام 2001");
    // With no Arabic summary the school's English one is drawn in its own
    // left-to-right element (so its full stop and the clamp's ellipsis stay at
    // the end of the line) and marked English only (AR1).
    expect(html).toMatch(
      new RegExp(`<p[^>]*lang="en"[^>]*dir="ltr"[^>]*>${school.summary}</p>`),
    );
    expect(html).toContain("English only");
    // No physical left or right in the card's own classes.
    const own = html.replace(/<svg[\s\S]*?<\/svg>/g, "");
    expect(own).not.toMatch(
      /class="[^"]*\b(?:ml|mr|pl|pr|left|right|text-left|text-right)-/,
    );
  });

  it("does not render an image without alt text", () => {
    const withCover: SchoolSearchResult = {
      ...school,
      coverImageUrl: "https://example.invalid/cover.jpg",
      coverImageAlt: "A placeholder cover photograph.",
    };

    const html = renderToStaticMarkup(<SchoolCard school={withCover} />);

    // Every <img> that appears must carry a non-empty alt attribute.
    const images = html.match(/<img\b[^>]*>/g) ?? [];
    expect(images.length).toBeGreaterThan(0);
    for (const img of images) {
      expect(img).toMatch(/alt="[^"]+"/);
    }
    // And the generated illustration is not drawn as well.
    expect(html).not.toContain("Illustration:");
  });

  it("draws the city card, not an <img>, when the cover address is unsafe", () => {
    for (const coverImageUrl of [
      "data:image/svg+xml,<svg/>",
      "javascript:alert(1)",
      "//evil.test/cover.jpg",
      "/\t/evil.test/cover.jpg",
      "/\n/evil.test/cover.jpg",
      "https://user:pw@evil.test/cover.jpg",
    ]) {
      const html = renderToStaticMarkup(
        <SchoolCard
          school={{
            ...school,
            coverImageUrl,
            coverImageAlt: "A cover photograph.",
          }}
        />,
      );
      expect(html).not.toMatch(/<img\b/);
      expect(html).toContain("Illustration");
    }
  });

  describe("save heart", () => {
    const withToasts = (node: React.ReactNode) =>
      renderToStaticMarkup(<ToastProvider locale="en">{node}</ToastProvider>);

    it("is absent unless the page asks for it", () => {
      expect(
        renderToStaticMarkup(<SchoolCard school={school} />),
      ).not.toContain("Save Render Test School");
    });

    it("is a 44px toggle named for the school, above the card link", () => {
      const html = withToasts(
        <SchoolCard
          school={school}
          save={{
            signedIn: true,
            saved: true,
            itemIds: ["a"],
            returnTo: "/schools",
          }}
        />,
      );
      expect(html).toContain('aria-label="Save Render Test School"');
      expect(html).toContain('aria-pressed="true"');
      expect(html).toContain("size-11");
      expect(html).toContain("z-10");
    });

    it("is a link to sign in for a visitor, returning to the same search", () => {
      const html = withToasts(
        <SchoolCard
          school={school}
          save={{
            signedIn: false,
            saved: false,
            itemIds: [],
            returnTo: "/schools?country=gb&page=2",
          }}
        />,
      );
      expect(html).toContain(
        'href="/login?next=%2Fschools%3Fcountry%3Dgb%26page%3D2"',
      );
      expect(html).toContain('aria-label="Sign in to save Render Test School"');
    });
  });
});

describe("PriceList", () => {
  it("labels each line with its own unit", () => {
    const html = renderToStaticMarkup(
      <PriceList
        prices={[
          { currency: "GBP", unit: "per_week", lowestPriceMinor: 40000 },
          { currency: "GBP", unit: "per_course", lowestPriceMinor: 10000 },
        ]}
      />,
    );
    expect(html).toContain("/ week");
    expect(html).toContain("per course");
    expect(html.match(/<p>/g)).toHaveLength(2);
  });
});
