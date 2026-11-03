import { describe, expect, it } from "vitest";

import {
  computeQuote,
  MAX_QUOTE_MINOR,
  MAX_WEEKS,
  QuoteError,
  type QuoteInput,
} from "@/server/domain/quote";

const base: QuoteInput = {
  priceAmountMinor: 24000,
  priceCurrency: "GBP",
  priceUnit: "per_week",
  enrolmentFeeMinor: 5000,
  weeks: 4,
  minWeeks: 1,
  maxWeeks: 24,
};

function codeOf(input: QuoteInput): string | undefined {
  try {
    computeQuote(input);
  } catch (error) {
    if (error instanceof QuoteError) return error.code;
    throw error;
  }
  return undefined;
}

describe("computeQuote", () => {
  it("multiplies a per-week price by the weeks and adds the fee once", () => {
    expect(computeQuote(base)).toEqual({
      tuitionMinor: 96000,
      enrolmentFeeMinor: 5000,
      totalMinor: 101000,
      currency: "GBP",
      weeks: 4,
      priceUnit: "per_week",
      indicative: false,
      enrolmentFeePublished: true,
    });
  });

  it("charges a per-course price once, whatever the weeks", () => {
    const quote = computeQuote({
      ...base,
      priceUnit: "per_course",
      priceAmountMinor: 120000,
      weeks: 8,
    });
    expect(quote.tuitionMinor).toBe(120000);
    expect(quote.totalMinor).toBe(125000);
    expect(quote.weeks).toBe(8);
  });

  it("a per-course price needs no weeks", () => {
    const quote = computeQuote({
      ...base,
      priceUnit: "per_course",
      weeks: null,
    });
    expect(quote.totalMinor).toBe(24000 + 5000);
    expect(quote.weeks).toBeNull();
  });

  it("a zero fee adds nothing", () => {
    expect(computeQuote({ ...base, enrolmentFeeMinor: 0 }).totalMinor).toBe(
      96000,
    );
  });

  it("accepts the minimum and the maximum, and refuses either side", () => {
    const bounded = { ...base, minWeeks: 2, maxWeeks: 12 };
    expect(computeQuote({ ...bounded, weeks: 2 }).weeks).toBe(2);
    expect(computeQuote({ ...bounded, weeks: 12 }).weeks).toBe(12);
    expect(codeOf({ ...bounded, weeks: 1 })).toBe("weeks_out_of_range");
    expect(codeOf({ ...bounded, weeks: 13 })).toBe("weeks_out_of_range");
  });

  it("treats a null maximum as open-ended", () => {
    const open = { ...base, minWeeks: 4, maxWeeks: null };
    expect(computeQuote({ ...open, weeks: 52 }).weeks).toBe(52);
    expect(codeOf({ ...open, weeks: 3 })).toBe("weeks_out_of_range");
  });

  it("requires weeks for a per-week price", () => {
    expect(codeOf({ ...base, weeks: null })).toBe("weeks_required");
  });

  it("refuses weeks that are not whole numbers", () => {
    expect(codeOf({ ...base, weeks: 2.5 })).toBe("weeks_not_integer");
    expect(codeOf({ ...base, weeks: Number.NaN })).toBe("weeks_not_integer");
    expect(codeOf({ ...base, weeks: Infinity })).toBe("weeks_not_integer");
  });

  it("range-checks weeks even when the price is per course", () => {
    expect(
      codeOf({ ...base, priceUnit: "per_course", weeks: 99, maxWeeks: 12 }),
    ).toBe("weeks_out_of_range");
  });

  it("refuses an amount that is not a non-negative whole number", () => {
    expect(codeOf({ ...base, priceAmountMinor: 10.5 })).toBe("amount_invalid");
    expect(codeOf({ ...base, priceAmountMinor: -1 })).toBe("amount_invalid");
    expect(codeOf({ ...base, enrolmentFeeMinor: 0.1 })).toBe("amount_invalid");
  });

  it("names a price unit that is not a course unit as its own fault, not a bad amount", () => {
    // A course priced per night is a data fault on the server side, not
    // something the person can fix by changing what they typed.
    expect(codeOf({ ...base, priceUnit: "per_night" })).toBe(
      "unit_unsupported",
    );
    expect(codeOf({ ...base, priceUnit: "per_year" as never })).toBe(
      "unit_unsupported",
    );
  });

  it("trusts neither limit blindly: min is a whole number from 1, max is null or at least min", () => {
    const bad = (over: Partial<QuoteInput>) => codeOf({ ...base, ...over });
    expect(bad({ minWeeks: 0 })).toBe("limits_invalid");
    expect(bad({ minWeeks: -3 })).toBe("limits_invalid");
    expect(bad({ minWeeks: Number.NaN })).toBe("limits_invalid");
    expect(bad({ minWeeks: undefined as never })).toBe("limits_invalid");
    expect(bad({ minWeeks: 1.5 })).toBe("limits_invalid");
    expect(bad({ minWeeks: 4, maxWeeks: 3 })).toBe("limits_invalid");
    expect(bad({ maxWeeks: Number.NaN })).toBe("limits_invalid");
    expect(bad({ maxWeeks: undefined as never })).toBe("limits_invalid");
    expect(bad({ maxWeeks: Infinity })).toBe("limits_invalid");
    // Valid edges still work.
    expect(bad({ minWeeks: 4, maxWeeks: 4, weeks: 4 })).toBeUndefined();
    expect(bad({ minWeeks: 1, maxWeeks: null })).toBeUndefined();
  });

  it("carries the limits it was given on the error, for a client to say what was allowed", () => {
    try {
      computeQuote({ ...base, weeks: 99 });
      throw new Error("expected a throw");
    } catch (error) {
      expect(error).toBeInstanceOf(QuoteError);
      expect(error).toMatchObject({
        code: "weeks_out_of_range",
        minWeeks: 1,
        maxWeeks: 24,
      });
    }
  });

  it("never returns a float: a product past the safe range throws", () => {
    expect(
      codeOf({
        ...base,
        priceAmountMinor: Number.MAX_SAFE_INTEGER,
        weeks: 2,
        minWeeks: 1,
        maxWeeks: null,
      }),
    ).toBe("overflow");
    expect(
      codeOf({
        ...base,
        priceAmountMinor: Number.MAX_SAFE_INTEGER,
        enrolmentFeeMinor: 5,
        priceUnit: "per_course",
        weeks: null,
      }),
    ).toBe("overflow");
  });

  it("stops at the largest total the application column can hold", () => {
    expect(MAX_QUOTE_MINOR).toBe(2_147_483_647);
    const atCap = computeQuote({
      ...base,
      priceUnit: "per_course",
      priceAmountMinor: MAX_QUOTE_MINOR,
      enrolmentFeeMinor: 0,
      weeks: null,
    });
    expect(atCap.totalMinor).toBe(MAX_QUOTE_MINOR);
    expect(
      codeOf({
        ...base,
        priceUnit: "per_course",
        priceAmountMinor: MAX_QUOTE_MINOR,
        enrolmentFeeMinor: 1,
        weeks: null,
      }),
    ).toBe("overflow");
  });

  it("keeps whole minor units for 0-decimal and 3-decimal currencies", () => {
    // JPY has no minor unit: 15,000 is fifteen thousand yen.
    expect(
      computeQuote({
        ...base,
        priceCurrency: "JPY",
        priceAmountMinor: 15000,
        enrolmentFeeMinor: 10000,
        weeks: 3,
      }),
    ).toMatchObject({ totalMinor: 55000, currency: "JPY" });
    // KWD has 1000 fils: 250.000 KWD a week is 250000 minor units.
    expect(
      computeQuote({
        ...base,
        priceCurrency: "KWD",
        priceAmountMinor: 250000,
        enrolmentFeeMinor: 15500,
        weeks: 4,
      }),
    ).toMatchObject({ totalMinor: 1_015_500, currency: "KWD" });
  });

  it("stays exact at the longest stay (no float involved)", () => {
    // 10 minor units a week for 520 weeks plus a fee, with no float involved.
    const quote = computeQuote({
      ...base,
      priceAmountMinor: 10,
      enrolmentFeeMinor: 1,
      weeks: 520,
      maxWeeks: null,
    });
    expect(quote.totalMinor).toBe(5201);
    expect(Number.isInteger(quote.totalMinor)).toBe(true);
  });

  it("refuses more weeks than the integer column holds, even when the total would fit", () => {
    expect(MAX_WEEKS).toBe(2_147_483_647);
    const open = {
      ...base,
      priceUnit: "per_course" as const,
      minWeeks: 1,
      maxWeeks: null,
    };
    expect(computeQuote({ ...open, weeks: MAX_WEEKS }).weeks).toBe(MAX_WEEKS);
    for (const weeks of [MAX_WEEKS + 1, 3_000_000_000]) {
      expect(codeOf({ ...open, weeks })).toBe("weeks_out_of_range");
    }
    // A free per-week course (the total cap cannot bind) too.
    expect(
      codeOf({
        ...base,
        priceAmountMinor: 0,
        enrolmentFeeMinor: 0,
        minWeeks: 1,
        maxWeeks: null,
        weeks: MAX_WEEKS + 1,
      }),
    ).toBe("weeks_out_of_range");
  });
});

describe("computeQuote with the school's price ladder, basis and promotion", () => {
  const cork: QuoteInput = {
    ...base,
    priceAmountMinor: 29500,
    priceCurrency: "EUR",
    enrolmentFeeMinor: 7500,
    minWeeks: 1,
    maxWeeks: null,
    priceBasis: "from",
    priceTiers: [
      { fromWeeks: 1, priceMinor: 29500 },
      { fromWeeks: 5, priceMinor: 26000 },
      { fromWeeks: 12, priceMinor: 23000 },
      { fromWeeks: 24, priceMinor: 20500 },
      { fromWeeks: 36, priceMinor: 19500 },
    ],
    today: "2026-11-02",
  };

  it.each([
    [1, 29500],
    [4, 29500],
    [5, 26000],
    [11, 26000],
    [12, 23000],
    [24, 20500],
    [36, 19500],
    [60, 19500],
  ])(
    "%i weeks uses the tier that starts at or before it (%i a week)",
    (weeks, rate) => {
      const quote = computeQuote({ ...cork, weeks });
      expect(quote.tuitionMinor).toBe(rate * weeks);
      expect(quote.totalMinor).toBe(rate * weeks + 7500);
    },
  );

  it("12 weeks is the ladder (276000 + fee), not 12 x the list price", () => {
    expect(computeQuote({ ...cork, weeks: 12 }).totalMinor).toBe(283500);
  });

  it("a ladder makes a 'from' price a real total, not an indicative one", () => {
    expect(computeQuote({ ...cork, weeks: 12 }).indicative).toBe(false);
  });

  it("a 'from' price with no ladder is indicative", () => {
    const quote = computeQuote({ ...cork, priceTiers: [], weeks: 4 });
    expect(quote.indicative).toBe(true);
    expect(quote.tuitionMinor).toBe(29500 * 4);
  });

  it("an 'estimate' is indicative even with a ladder", () => {
    expect(
      computeQuote({ ...cork, priceBasis: "estimate", weeks: 4 }).indicative,
    ).toBe(true);
  });

  it("an exact price, and a legacy price with no basis, are not indicative", () => {
    expect(
      computeQuote({ ...cork, priceBasis: "exact", priceTiers: [] }).indicative,
    ).toBe(false);
    expect(
      computeQuote({ ...cork, priceBasis: null, priceTiers: [] }).indicative,
    ).toBe(false);
    expect(computeQuote(base).indicative).toBe(false);
  });

  it("a per-course price ignores the ladder", () => {
    const quote = computeQuote({ ...cork, priceUnit: "per_course", weeks: 12 });
    expect(quote.tuitionMinor).toBe(29500);
  });

  const promo = {
    ...base,
    priceAmountMinor: 30000,
    priceBasis: "exact" as const,
    promoPriceMinor: 27000,
    today: "2026-11-02",
  };

  it("a running promotion replaces the list price (the end date itself still runs)", () => {
    expect(
      computeQuote({ ...promo, promoEndsOn: "2026-12-31", weeks: 2 })
        .tuitionMinor,
    ).toBe(54000);
    expect(
      computeQuote({ ...promo, promoEndsOn: "2026-11-02", weeks: 2 })
        .tuitionMinor,
    ).toBe(54000);
  });

  it("an ended promotion is ignored", () => {
    expect(
      computeQuote({ ...promo, promoEndsOn: "2026-11-01", weeks: 2 })
        .tuitionMinor,
    ).toBe(60000);
  });

  it("a promotion does not change a ladder price", () => {
    const quote = computeQuote({
      ...cork,
      promoPriceMinor: 100,
      promoEndsOn: "2026-12-31",
      weeks: 12,
    });
    expect(quote.tuitionMinor).toBe(276000);
  });
});

describe("computeQuote with an unpublished enrolment fee", () => {
  it("is indicative: the total leaves the fee out and must not be stored as exact", () => {
    const quote = computeQuote({
      ...base,
      enrolmentFeeMinor: 0,
      enrolmentFeePublished: false,
    });
    expect(quote.enrolmentFeePublished).toBe(false);
    expect(quote.indicative).toBe(true);
    expect(quote.totalMinor).toBe(96000);
  });

  it("a genuine 0 fee is an ordinary exact quote", () => {
    const quote = computeQuote({ ...base, enrolmentFeeMinor: 0 });
    expect(quote.enrolmentFeePublished).toBe(true);
    expect(quote.indicative).toBe(false);
  });
});
