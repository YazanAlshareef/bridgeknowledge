import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SchoolDetailHeader } from "@/components/discovery/SchoolDetailHeader";
import type {
  CourseSummary,
  SchoolDetailResult,
} from "@/server/services/school-search.types";

/**
 * The detail header used to pick a single "tuition from" figure by reducing
 * over `priceAmountMinor` across every course, ignoring the currency. That is
 * the same comparison already removed from `SchoolCard` and `ComparisonTable`:
 * 20000 pence and 100000 halalas are not on the same scale, so the smaller
 * integer is not the cheaper course, and whichever currency loses the
 * comparison disappears from the page entirely.
 *
 * These tests assert the rendered markup, because the bug is invisible to the
 * type system — both fields exist and both are numbers.
 */

function course(overrides: Partial<CourseSummary>): CourseSummary {
  return {
    id: crypto.randomUUID(),
    slug: "course",
    name: "Course",
    courseType: "general_english",
    description: null,
    lessonsPerWeek: 15,
    minWeeks: 2,
    maxWeeks: 12,
    minAge: 16,
    maxAge: null,
    minEnglishLevel: null,
    priceAmountMinor: 20000,
    priceCurrency: "GBP",
    priceUnit: "per_week",
    enrolmentFeeMinor: 0,
    ...overrides,
  };
}

const school: SchoolDetailResult = {
  id: "00000000-0000-0000-0000-000000000001",
  slug: "detail-header-test-school",
  name: "Detail Header Test School",
  description: null,
  websiteUrl: null,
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
  summary: null,
  accreditations: [],
  yearFounded: 2001,
  coverImageUrl: null,
  coverImageAlt: null,
  prices: [],
  images: [],
  courses: [],
  accommodations: [],
};

describe("SchoolDetailHeader tuition summary", () => {
  it("shows every currency the school prices in, not just one", () => {
    // £200.00 and SAR 1,000.00. The old reduce compared 20000 < 100000 and
    // kept the GBP course, so the riyal price never reached the page — even
    // though a Saudi family reading this page is the one that needs it.
    const dualCurrency: SchoolDetailResult = {
      ...school,
      prices: [
        { currency: "GBP", unit: "per_week", lowestPriceMinor: 20000 },
        { currency: "SAR", unit: "per_week", lowestPriceMinor: 100000 },
      ],
      courses: [
        course({ slug: "gbp", priceAmountMinor: 20000, priceCurrency: "GBP" }),
        course({ slug: "sar", priceAmountMinor: 100000, priceCurrency: "SAR" }),
      ],
    };

    const html = renderToStaticMarkup(
      <SchoolDetailHeader school={dualCurrency} />,
    );

    expect(html).toContain("200.00");
    expect(html).toContain("1,000.00");
  });

  it("shows the lowest price within each currency separately", () => {
    const manyCourses: SchoolDetailResult = {
      ...school,
      prices: [
        { currency: "GBP", unit: "per_week", lowestPriceMinor: 18000 },
        { currency: "SAR", unit: "per_week", lowestPriceMinor: 45000 },
      ],
      courses: [
        course({
          slug: "gbp-hi",
          priceAmountMinor: 35000,
          priceCurrency: "GBP",
        }),
        course({
          slug: "gbp-lo",
          priceAmountMinor: 18000,
          priceCurrency: "GBP",
        }),
        course({
          slug: "sar-hi",
          priceAmountMinor: 90000,
          priceCurrency: "SAR",
        }),
        course({
          slug: "sar-lo",
          priceAmountMinor: 45000,
          priceCurrency: "SAR",
        }),
      ],
    };

    const html = renderToStaticMarkup(
      <SchoolDetailHeader school={manyCourses} />,
    );

    // The cheapest in each currency, and neither of the dearer two.
    expect(html).toContain("180.00");
    expect(html).toContain("450.00");
    expect(html).not.toContain("350.00");
    expect(html).not.toContain("900.00");
  });

  it("respects a three-decimal currency", () => {
    // A Kuwaiti dinar is 1000 fils. Rendering 250000 as 2,500.00 would be
    // wrong by a factor of ten.
    const kuwaiti: SchoolDetailResult = {
      ...school,
      prices: [{ currency: "KWD", unit: "per_week", lowestPriceMinor: 250000 }],
      courses: [
        course({ slug: "kwd", priceAmountMinor: 250000, priceCurrency: "KWD" }),
      ],
    };

    const html = renderToStaticMarkup(<SchoolDetailHeader school={kuwaiti} />);

    expect(html).toContain("250.000");
    expect(html).not.toContain("2,500.00");
  });

  it("does not claim a price when the school has no published course", () => {
    const html = renderToStaticMarkup(<SchoolDetailHeader school={school} />);

    // formatMoney owns the wording; what matters is that no figure is invented.
    expect(html).not.toMatch(/\d+\.\d{2}/);
  });
});
