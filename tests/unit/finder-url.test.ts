import { describe, expect, it } from "vitest";

import {
  EMPTY_ANSWERS,
  MAX_BUDGET_MINOR,
  budgetToMinorUnits,
  buildFinderUrl,
  defaultCurrency,
  finderStepKeys,
  isBudgetValid,
  type FinderAnswers,
} from "@/components/home/finder-url";

const answers = (patch: Partial<FinderAnswers>): FinderAnswers => ({
  ...EMPTY_ANSWERS,
  ...patch,
});

const params = (url: string) => new URL(url, "http://x").searchParams;

describe("budgetToMinorUnits", () => {
  it("scales by the currency's own exponent, never by a hard-coded 100", () => {
    expect(budgetToMinorUnits("300", "GBP")).toBe(30_000); // 2 dp
    expect(budgetToMinorUnits("300", "JPY")).toBe(300); // 0 dp
    expect(budgetToMinorUnits("300", "KWD")).toBe(300_000); // 3 dp
  });

  it("reads Arabic-Indic digits", () => {
    expect(budgetToMinorUnits("٣٠٠", "GBP")).toBe(30_000);
  });

  it("ignores leading zeros and surrounding space", () => {
    expect(budgetToMinorUnits(" 0300 ", "GBP")).toBe(30_000);
  });

  it.each(["", "  ", "0", "00", "3.5", "3,5", "-5", "abc", "1e3", "12 3"])(
    "refuses %j instead of guessing",
    (value) => {
      expect(budgetToMinorUnits(value, "GBP")).toBeNull();
    },
  );

  it("refuses an amount above the API's ceiling, and accepts the ceiling", () => {
    expect(budgetToMinorUnits("10000000", "GBP")).toBe(MAX_BUDGET_MINOR);
    expect(budgetToMinorUnits("10000001", "GBP")).toBeNull();
    expect(budgetToMinorUnits("99999999999999999999", "GBP")).toBeNull();
  });

  it("needs a currency", () => {
    expect(budgetToMinorUnits("300", "")).toBeNull();
  });

  it("is always an integer", () => {
    for (const currency of ["GBP", "JPY", "KWD", "USD", "SAR"]) {
      expect(Number.isInteger(budgetToMinorUnits("123", currency))).toBe(true);
    }
  });
});

describe("isBudgetValid", () => {
  it("treats empty as no budget, and junk as invalid", () => {
    expect(isBudgetValid("", "GBP")).toBe(true);
    expect(isBudgetValid("  ", "GBP")).toBe(true);
    expect(isBudgetValid("300", "GBP")).toBe(true);
    expect(isBudgetValid("3.5", "GBP")).toBe(false);
    expect(isBudgetValid("300", "")).toBe(false);
  });
});

describe("buildFinderUrl", () => {
  it("is the bare results page when nothing is answered", () => {
    expect(buildFinderUrl(EMPTY_ANSWERS)).toBe("/schools");
    expect(buildFinderUrl(answers({ currency: "GBP" }))).toBe("/schools");
  });

  it("uses the search API's own parameter names", () => {
    const url = buildFinderUrl(
      answers({
        courseType: "ielts_preparation",
        country: "gb",
        currency: "GBP",
        budget: "300",
        length: "medium",
      }),
    );
    expect(url.startsWith("/schools?")).toBe(true);
    const p = params(url);
    expect(Object.fromEntries(p)).toEqual({
      courseType: "ielts_preparation",
      country: "gb",
      currency: "GBP",
      maxPrice: "30000",
      priceUnit: "per_week",
      minDuration: "5",
      maxDuration: "12",
    });
  });

  it("says the budget is per week, and only when there is a budget", () => {
    // `maxPrice` compares every course's price whatever its unit; without the
    // unit "per week" is not enforced and a 150.00 whole-course package passes
    // a 300.00 weekly budget.
    const withBudget = params(
      buildFinderUrl(answers({ currency: "GBP", budget: "300" })),
    );
    expect(withBudget.get("priceUnit")).toBe("per_week");

    expect(
      params(buildFinderUrl(answers({ currency: "GBP" }))).has("priceUnit"),
    ).toBe(false);
    expect(
      params(buildFinderUrl(answers({ currency: "GBP", budget: "3.5" }))).has(
        "priceUnit",
      ),
    ).toBe(false);
  });

  it("converts the budget to minor units per currency", () => {
    const at = (currency: string) =>
      params(buildFinderUrl(answers({ currency, budget: "250" }))).get(
        "maxPrice",
      );
    expect(at("GBP")).toBe("25000");
    expect(at("JPY")).toBe("250");
    expect(at("KWD")).toBe("250000");
  });

  it("always sends the currency with a price, and never one without", () => {
    const withBudget = params(
      buildFinderUrl(answers({ currency: "kwd", budget: "40" })),
    );
    expect(withBudget.get("currency")).toBe("KWD");
    expect(withBudget.has("maxPrice")).toBe(true);

    const noBudget = params(
      buildFinderUrl(answers({ currency: "KWD", budget: "" })),
    );
    expect(noBudget.has("currency")).toBe(false);
    expect(noBudget.has("maxPrice")).toBe(false);

    // An unusable budget adds neither: a price with no currency is a 400.
    const junk = params(
      buildFinderUrl(answers({ currency: "GBP", budget: "3.5" })),
    );
    expect(junk.has("currency")).toBe(false);
    expect(junk.has("maxPrice")).toBe(false);
  });

  it("omits every answer that is empty", () => {
    const p = params(buildFinderUrl(answers({ country: "gb" })));
    expect([...p.keys()]).toEqual(["country"]);
  });

  it("maps the three length choices to the API's duration bounds", () => {
    expect(params(buildFinderUrl(answers({ length: "short" })))).toEqual(
      new URLSearchParams({ maxDuration: "4" }),
    );
    expect(params(buildFinderUrl(answers({ length: "medium" })))).toEqual(
      new URLSearchParams({ minDuration: "5", maxDuration: "12" }),
    );
    expect(params(buildFinderUrl(answers({ length: "long" })))).toEqual(
      new URLSearchParams({ minDuration: "13" }),
    );
    expect([...params(buildFinderUrl(answers({ length: "any" })))]).toEqual([]);
  });
});

describe("finderStepKeys", () => {
  it("asks only the questions the catalogue can answer", () => {
    expect(
      finderStepKeys({ courseTypes: 8, countries: 7, currencies: 6 }),
    ).toEqual(["goal", "destination", "budget", "length"]);
    expect(
      finderStepKeys({ courseTypes: 8, countries: 7, currencies: 0 }),
    ).toEqual(["goal", "destination", "length"]);
    expect(
      finderStepKeys({ courseTypes: 0, countries: 0, currencies: 0 }),
    ).toEqual(["length"]);
  });
});

describe("defaultCurrency", () => {
  it("is the country's first billing currency, and empty with no country", () => {
    expect(defaultCurrency(["EUR"])).toBe("EUR");
    expect(defaultCurrency(["GBP", "SAR"])).toBe("GBP");
    expect(defaultCurrency([])).toBe("");
  });
});
