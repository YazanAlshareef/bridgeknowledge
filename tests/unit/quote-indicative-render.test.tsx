import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { QuoteTotal } from "@/components/discovery/QuoteSummary";
import { quoteForInput } from "@/components/discovery/course-page";
import type { Quote } from "@/server/domain/quote";

const guide: Quote = {
  tuitionMinor: 118000,
  enrolmentFeeMinor: 7500,
  totalMinor: 125500,
  currency: "EUR",
  weeks: 4,
  priceUnit: "per_week",
  indicative: true,
  enrolmentFeePublished: true,
};

describe("QuoteTotal with a guide price", () => {
  it.each([
    ["en", "price to be confirmed by the school"],
    ["ar", "السعر تؤكده المدرسة"],
  ] as const)(
    "says so in %s and does not read as an exact total",
    (locale, text) => {
      const html = renderToStaticMarkup(
        <QuoteTotal
          course={{ priceUnit: "per_week", priceCurrency: "EUR" }}
          quote={guide}
          locale={locale}
        />,
      );
      expect(html).toContain(text);
      expect(html).not.toMatch(/Total for|الإجمالي لمدة/);
    },
  );

  it("an exact quote carries no such note", () => {
    const html = renderToStaticMarkup(
      <QuoteTotal
        course={{ priceUnit: "per_week", priceCurrency: "EUR" }}
        quote={{ ...guide, indicative: false }}
        locale="en"
      />,
    );
    expect(html).not.toContain("confirmed by the school");
  });
});

describe("quoteForInput uses the ladder", () => {
  it("quotes 12 weeks from the tiers, as the server does", () => {
    const result = quoteForInput(
      {
        priceAmountMinor: 29500,
        priceCurrency: "EUR",
        priceUnit: "per_week",
        enrolmentFeeMinor: 7500,
        enrolmentFeePublished: true,
        minWeeks: 1,
        maxWeeks: null,
        priceBasis: "from",
        priceTiers: [
          { fromWeeks: 1, priceMinor: 29500 },
          { fromWeeks: 12, priceMinor: 23000 },
        ],
        promo: null,
      },
      "12",
    );
    expect(result).toMatchObject({
      ok: true,
      quote: { totalMinor: 283500, indicative: false },
    });
  });
});
