import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SchoolCard } from "@/components/discovery/SchoolCard";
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
  accreditations: [],
  yearFounded: 2001,
  prices: [{ currency: "GBP", lowestPriceMinor: 24000 }],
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
  it("renders a formatted price, not an empty slot", () => {
    const html = renderToStaticMarkup(<SchoolCard school={school} />);

    // 24000 pence is £240.00. Both the digits and the currency must survive
    // the journey from the service shape to the screen.
    expect(html).toContain("240.00");
    expect(html).toMatch(/£|GBP/);

    // The raw minor-unit integer must never reach the page. "24000" on a
    // price line means someone rendered the stored value directly.
    expect(html).not.toContain(">24000<");
  });

  it("renders one line per currency when a school prices in two", () => {
    // A London centre with a riyal-priced summer intake. There is no exchange
    // rate in this system, so both amounts must appear — collapsing them to a
    // single "lowest" would silently pick a winner across currencies.
    const dualCurrency: SchoolSearchResult = {
      ...school,
      prices: [
        { currency: "GBP", lowestPriceMinor: 24000 },
        { currency: "SAR", lowestPriceMinor: 111100 },
      ],
    };

    const html = renderToStaticMarkup(<SchoolCard school={dualCurrency} />);

    expect(html).toContain("240.00");
    expect(html).toContain("1,111.00");
  });

  it("respects the currency's own decimal exponent", () => {
    // A Kuwaiti dinar is 1000 fils, not 100. If this renders as 250.00 the
    // amount is wrong by a factor of ten — the kind of error a family notices
    // at the bank, not on the page.
    const kuwaiti: SchoolSearchResult = {
      ...school,
      prices: [{ currency: "KWD", lowestPriceMinor: 250000 }],
    };

    const html = renderToStaticMarkup(<SchoolCard school={kuwaiti} />);

    expect(html).toContain("250.000");
    expect(html).not.toContain("2,500.00");
  });

  it("counts courses and isolates English listing text in Arabic", () => {
    const html = renderToStaticMarkup(
      <SchoolCard school={school} locale="ar" />,
    );

    // 3 takes the plural. "3 دورة", the old hand-written form, is broken
    // Arabic for every count but 11 and up.
    expect(html).toContain("3 دورات");
    // The school's own English summary is isolated, so its full stop does
    // not jump to the front of the line in a right-to-left card.
    expect(html).toContain(`<bdi>${school.summary}</bdi>`);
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
  });
});
