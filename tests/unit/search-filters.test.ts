import { describe, expect, it } from "vitest";

import {
  EMPTY_FILTERS,
  activeFilterKeys,
  amountToMinor,
  buildActiveFilters,
  buildSearchHref,
  buildSearchQuery,
  countActiveFilters,
  filtersFromForm,
  minorToAmountBox,
  parseSearch,
  toServiceParams,
  withSort,
  withoutFilter,
  type FilterValues,
} from "@/components/discovery/search-filters";
import type { CountryOption } from "@/server/services/destinations.types";

const f = (patch: Partial<FilterValues>): FilterValues => ({
  ...EMPTY_FILTERS,
  ...patch,
});

const params = (href: string) => new URL(href, "http://x").searchParams;

const COUNTRIES: CountryOption[] = [
  {
    code: "gb",
    nameEn: "United Kingdom",
    nameAr: "المملكة المتحدة",
    slug: "united-kingdom",
    schoolCount: 5,
    currencies: ["GBP"],
    cities: [
      {
        id: "1",
        nameEn: "London",
        nameAr: "لندن",
        slug: "london",
        schoolCount: 3,
      },
    ],
  },
];

const context = {
  countries: COUNTRIES,
  copy: {
    name: (value: string) => `Name: ${value}`,
    level: (value: string) => `Level ${value}`,
    currency: (value: string) => `Currency: ${value}`,
  },
};

describe("amountToMinor", () => {
  it("scales by the currency's own exponent, never by a hard-coded 100", () => {
    expect(amountToMinor("300", "GBP", "max")).toEqual({
      kind: "ok",
      minor: "30000",
    });
    expect(amountToMinor("300", "JPY", "max")).toEqual({
      kind: "ok",
      minor: "300",
    });
    expect(amountToMinor("300", "KWD", "max")).toEqual({
      kind: "ok",
      minor: "300000",
    });
  });

  it("reads Arabic-Indic digits", () => {
    expect(amountToMinor("٣٠٠", "GBP", "max")).toEqual({
      kind: "ok",
      minor: "30000",
    });
  });

  it("treats nothing, and a minimum of 0, as no bound", () => {
    expect(amountToMinor("", "GBP", "min")).toEqual({ kind: "empty" });
    expect(amountToMinor("  ", "GBP", "max")).toEqual({ kind: "empty" });
    expect(amountToMinor("0", "GBP", "min")).toEqual({ kind: "empty" });
    expect(amountToMinor("000", "GBP", "min")).toEqual({ kind: "empty" });
  });

  it.each(["0", "3.5", "3,5", "-5", "abc", "1e3", "12 3", "99999999999999"])(
    "refuses a maximum of %j instead of guessing",
    (value) => {
      expect(amountToMinor(value, "GBP", "max")).toEqual({ kind: "invalid" });
    },
  );
});

describe("minorToAmountBox", () => {
  it("shows whole major units, and keeps a fraction rather than rounding it", () => {
    expect(minorToAmountBox("30000", "GBP")).toBe("300");
    expect(minorToAmountBox("300000", "KWD")).toBe("300");
    expect(minorToAmountBox("300", "JPY")).toBe("300");
    expect(minorToAmountBox("25050", "GBP")).toBe("250.50");
  });

  it("round-trips with amountToMinor", () => {
    for (const currency of ["GBP", "KWD", "JPY", "USD", "SAR"]) {
      const minor = amountToMinor("123", currency, "max");
      expect(minor.kind).toBe("ok");
      if (minor.kind !== "ok") continue;
      expect(minorToAmountBox(minor.minor, currency)).toBe("123");
    }
  });

  it("leaves what it cannot read alone", () => {
    expect(minorToAmountBox("abc", "GBP")).toBe("abc");
    expect(minorToAmountBox("30000", "")).toBe("30000");
  });
});

describe("buildSearchHref / parseSearch round trip", () => {
  const everything = f({
    name: "Thames",
    country: "gb",
    city: "london",
    courseType: "ielts_preparation",
    level: "B1",
    currency: "GBP",
    minPrice: "10000",
    maxPrice: "30000",
    priceUnit: "per_week",
    minDuration: "4",
    maxDuration: "12",
    sort: "price_asc",
  });

  it("is the bare results page for no filters", () => {
    expect(buildSearchHref(EMPTY_FILTERS)).toBe("/schools");
    expect(buildSearchHref(EMPTY_FILTERS, 1)).toBe("/schools");
  });

  it("omits every empty and default value", () => {
    const query = params(buildSearchHref(f({ country: "gb", sort: "name" })));
    expect([...query.keys()]).toEqual(["country"]);
  });

  it("writes page only from 2", () => {
    expect(params(buildSearchHref(everything, 1)).has("page")).toBe(false);
    expect(params(buildSearchHref(everything, 3)).get("page")).toBe("3");
  });

  it("round-trips every filter through its own URL", () => {
    const href = buildSearchHref(everything, 2);
    const parsed = parseSearch(Object.fromEntries(params(href)));
    expect(parsed.filters).toEqual(everything);
    expect(parsed.page).toBe(2);
    expect(parsed.errors).toEqual({});
    // Already canonical: no redirect.
    expect(parsed.canonicalHref).toBeNull();
  });

  it("uses the search API's own parameter names", () => {
    expect(Object.fromEntries(params(buildSearchHref(everything)))).toEqual({
      name: "Thames",
      country: "gb",
      city: "london",
      courseType: "ielts_preparation",
      level: "B1",
      currency: "GBP",
      minPrice: "10000",
      maxPrice: "30000",
      priceUnit: "per_week",
      minDuration: "4",
      maxDuration: "12",
      sort: "price_asc",
    });
  });

  it("only sends a unit with a price or a price sort", () => {
    expect(
      params(
        buildSearchHref(f({ currency: "GBP", priceUnit: "per_week" })),
      ).has("priceUnit"),
    ).toBe(false);
    expect(
      params(
        buildSearchHref(
          f({ currency: "GBP", maxPrice: "1", priceUnit: "per_week" }),
        ),
      ).get("priceUnit"),
    ).toBe("per_week");
    expect(
      params(
        buildSearchHref(
          f({ currency: "GBP", sort: "price_desc", priceUnit: "per_week" }),
        ),
      ).get("priceUnit"),
    ).toBe("per_week");
  });

  it("reads the first of a repeated parameter, not a multi-select", () => {
    const parsed = parseSearch({ city: ["a", "b"], country: ["gb", "us"] });
    expect(parsed.filters.city).toBe("a");
    expect(parsed.filters.country).toBe("gb");
  });

  it("falls back to name order for an unknown sort", () => {
    expect(parseSearch({ sort: "banana" }).filters.sort).toBe("name");
  });

  it("keeps an unknown level for the service to reject, not silently dropped", () => {
    expect(parseSearch({ level: "Z9" }).filters.level).toBe("Z9");
    expect(toServiceParams(f({ level: "Z9" }), 1).level).toBe("Z9");
  });
});

describe("the finder's link is already a canonical search", () => {
  it("is read, kept and not redirected", () => {
    const parsed = parseSearch({
      courseType: "ielts_preparation",
      country: "gb",
      currency: "GBP",
      maxPrice: "30000",
      priceUnit: "per_week",
      minDuration: "5",
      maxDuration: "12",
    });
    expect(parsed.errors).toEqual({});
    expect(parsed.canonicalHref).toBeNull();
    expect(parsed.filters.maxPrice).toBe("30000");
    expect(parsed.filters.priceUnit).toBe("per_week");
    expect(parsed.priceBoxes).toEqual({ min: "", max: "300" });
  });
});

describe("a plain form post (no JavaScript)", () => {
  it("converts the major-unit boxes and redirects to the clean address", () => {
    const parsed = parseSearch({
      name: "",
      country: "gb",
      city: "",
      courseType: "",
      level: "",
      currency: "GBP",
      minPriceMajor: "",
      maxPriceMajor: "300",
      priceUnit: "per_week",
      minDuration: "",
      maxDuration: "",
      sort: "name",
    });
    expect(parsed.errors).toEqual({});
    expect(parsed.filters.maxPrice).toBe("30000");
    expect(parsed.canonicalHref).not.toBeNull();
    expect(Object.fromEntries(params(parsed.canonicalHref!))).toEqual({
      country: "gb",
      currency: "GBP",
      maxPrice: "30000",
      priceUnit: "per_week",
    });
  });

  it("redirects away blank fields, an explicit default sort and page 1", () => {
    for (const bad of [
      { name: "" },
      { sort: "name" },
      { page: "1" },
      { country: " gb " },
      { priceUnit: "per_week" }, // no price: the unit is dropped
    ]) {
      const parsed = parseSearch({ country: "gb", ...bad });
      expect(parsed.canonicalHref, JSON.stringify(bad)).not.toBeNull();
      expect(
        parseSearch(Object.fromEntries(params(parsed.canonicalHref!))),
      ).toMatchObject({ canonicalHref: null });
    }
  });

  it("does not redirect an address that is already clean, whatever its order", () => {
    expect(parseSearch({ country: "gb" }).canonicalHref).toBeNull();
    expect(
      parseSearch({ sort: "price_asc", currency: "GBP", country: "gb" })
        .canonicalHref,
    ).toBeNull();
  });

  it("converts per the currency's exponent", () => {
    const at = (currency: string) =>
      parseSearch({ currency, maxPriceMajor: "250" }).filters.maxPrice;
    expect(at("GBP")).toBe("25000");
    expect(at("JPY")).toBe("250");
    expect(at("KWD")).toBe("250000");
  });
});

describe("price needs a currency (the filter panel's known trap)", () => {
  it("says so for a price with no currency, and does not redirect", () => {
    const parsed = parseSearch({ maxPriceMajor: "300" });
    expect(parsed.errors.price).toBe("priceNeedsCurrency");
    expect(parsed.canonicalHref).toBeNull();
    // The typed text stays in the box so it can be corrected in place.
    expect(parsed.priceBoxes.max).toBe("300");
  });

  it("says so for a hand-edited minor-unit price with no currency", () => {
    expect(parseSearch({ maxPrice: "30000" }).errors.price).toBe(
      "priceNeedsCurrency",
    );
    expect(parseSearch({ minPrice: "1000" }).errors.price).toBe(
      "priceNeedsCurrency",
    );
  });

  it("says so for a price sort with no currency", () => {
    expect(parseSearch({ sort: "price_asc" }).errors.sort).toBe(
      "sortNeedsCurrency",
    );
    expect(parseSearch({ sort: "price_desc" }).errors.sort).toBe(
      "sortNeedsCurrency",
    );
    expect(parseSearch({ sort: "price_asc", currency: "GBP" }).errors).toEqual(
      {},
    );
  });

  it("refuses a fraction, an impossible range and an absurd amount", () => {
    expect(
      parseSearch({ currency: "GBP", maxPriceMajor: "3.5" }).errors.price,
    ).toBe("priceInvalid");
    expect(
      parseSearch({ currency: "GBP", maxPriceMajor: "0" }).errors.price,
    ).toBe("priceInvalid");
    expect(
      parseSearch({
        currency: "GBP",
        minPriceMajor: "500",
        maxPriceMajor: "300",
      }).errors.price,
    ).toBe("priceRange");
    expect(
      parseSearch({ currency: "GBP", maxPriceMajor: "99999999999" }).errors
        .price,
    ).toBe("priceInvalid");
  });

  it("does not let the form send a price without a currency to the service", () => {
    const { filters, errors } = filtersFromForm({
      maxPriceMajor: "300",
      priceUnit: "per_week",
    });
    expect(errors.price).toBe("priceNeedsCurrency");
    expect(filters.maxPrice).toBe("");
  });
});

describe("duration", () => {
  it("accepts whole weeks and reads Arabic digits", () => {
    const parsed = parseSearch({ minDuration: "٤", maxDuration: "12" });
    expect(parsed.errors).toEqual({});
    expect(parsed.filters.minDuration).toBe("4");
  });

  it.each(["0", "521", "abc", "4.5", "-2"])("refuses %j", (value) => {
    expect(parseSearch({ maxDuration: value }).errors.duration).toBe(
      "durationInvalid",
    );
  });

  it("refuses a minimum above the maximum", () => {
    expect(
      parseSearch({ minDuration: "12", maxDuration: "4" }).errors.duration,
    ).toBe("durationRange");
  });
});

describe("filtersFromForm", () => {
  it("builds the filters a form means, per week, in minor units", () => {
    const { filters, errors } = filtersFromForm({
      name: " Thames ",
      country: "gb",
      city: "london",
      courseType: "general_english",
      level: "B2",
      currency: "GBP",
      minPriceMajor: "100",
      maxPriceMajor: "300",
      minDuration: "4",
      maxDuration: "12",
      sort: "price_asc",
    });
    expect(errors).toEqual({});
    expect(filters).toEqual({
      name: "Thames",
      country: "gb",
      city: "london",
      courseType: "general_english",
      level: "B2",
      currency: "GBP",
      minPrice: "10000",
      maxPrice: "30000",
      priceUnit: "per_week",
      minDuration: "4",
      maxDuration: "12",
      sort: "price_asc",
    });
  });

  it("omits the unit with no price and no price sort", () => {
    expect(
      filtersFromForm({ currency: "GBP", priceUnit: "per_week" }).filters
        .priceUnit,
    ).toBe("");
  });

  it("makes a price sort per week too", () => {
    expect(withSort(f({ currency: "GBP" }), "price_asc").priceUnit).toBe(
      "per_week",
    );
    expect(
      withSort(f({ currency: "GBP", sort: "price_asc" }), "name").priceUnit,
    ).toBe("");
  });
});

describe("toServiceParams", () => {
  it("is the API's parameters, with no empty strings", () => {
    expect(toServiceParams(EMPTY_FILTERS, 1)).toEqual({ page: 1 });
    expect(
      toServiceParams(
        f({
          country: "gb",
          currency: "GBP",
          maxPrice: "30000",
          priceUnit: "per_week",
          sort: "price_asc",
        }),
        3,
      ),
    ).toEqual({
      page: 3,
      country: "gb",
      currency: "GBP",
      maxPrice: "30000",
      priceUnit: "per_week",
      sort: "price_asc",
    });
  });
});

describe("active filters", () => {
  const all = f({
    name: "Thames",
    country: "gb",
    city: "london",
    courseType: "ielts_preparation",
    level: "B1",
    currency: "GBP",
    maxPrice: "24000",
    priceUnit: "per_week",
    minDuration: "4",
    maxDuration: "12",
  });

  it("is empty for no filters, and a sort alone is not a filter", () => {
    expect(activeFilterKeys(EMPTY_FILTERS)).toEqual([]);
    expect(countActiveFilters(f({ sort: "price_asc" }))).toBe(0);
  });

  it("counts each filter once, with the currency folded into the price", () => {
    expect(countActiveFilters(all)).toBe(8 - 1); // currency is part of price
    expect(countActiveFilters(f({ currency: "GBP" }))).toBe(1);
    expect(countActiveFilters(f({ currency: "GBP", maxPrice: "1" }))).toBe(1);
  });

  it("labels with display names, not slugs or codes", () => {
    const chips = buildActiveFilters(all, context, "en");
    expect(chips.map((chip) => chip.label)).toEqual([
      "Name: Thames",
      "United Kingdom",
      "London",
      "IELTS Preparation",
      "Level B1",
      "≤ £240 / week",
      "4–12 weeks",
    ]);
  });

  it("labels in Arabic with the Arabic names", () => {
    const chips = buildActiveFilters(all, context, "ar");
    expect(chips[1]?.label).toBe("المملكة المتحدة");
    expect(chips[2]?.label).toBe("لندن");
    expect(chips[3]?.label).toBe("تحضير آيلتس");
    expect(chips.at(-1)?.label).toBe("من 4 إلى 12 أسبوعًا");
    expect(chips.at(-2)?.label).toContain("حتى");
    expect(chips.at(-2)?.label).toContain("/ أسبوع");
  });

  it("formats the price per the currency, trimming a whole amount only", () => {
    const label = (patch: Partial<FilterValues>) =>
      buildActiveFilters(
        f({ currency: "GBP", priceUnit: "per_week", ...patch }),
        context,
        "en",
      )[0]?.label;
    expect(label({ maxPrice: "24000" })).toBe("≤ £240 / week");
    expect(label({ maxPrice: "24050" })).toBe("≤ £240.50 / week");
    expect(label({ minPrice: "10000" })).toBe("≥ £100 / week");
    expect(label({ minPrice: "10000", maxPrice: "24000" })).toBe(
      "£100 – £240 / week",
    );
    expect(
      buildActiveFilters(
        f({ currency: "KWD", maxPrice: "250000", priceUnit: "per_week" }),
        context,
        "en",
      )[0]?.label.replace(/\u00a0/g, " "),
    ).toBe("≤ KWD 250 / week");
  });

  it("makes each chip a link to the same search without it", () => {
    for (const chip of buildActiveFilters(all, context, "en")) {
      const without = parseSearch(Object.fromEntries(params(chip.href)));
      expect(without.errors, chip.key).toEqual({});
      expect(without.canonicalHref, chip.key).toBeNull();
      expect(activeFilterKeys(without.filters)).not.toContain(chip.key);
      expect(
        countActiveFilters(without.filters),
        `${chip.key} removes exactly one`,
      ).toBe(countActiveFilters(all) - 1);
    }
  });

  it("drops page from a chip's link (a filter change starts at page 1)", () => {
    for (const chip of buildActiveFilters(all, context, "en")) {
      expect(params(chip.href).has("page")).toBe(false);
    }
  });

  it("removing the price keeps the currency a price sort needs", () => {
    const sorted = f({
      currency: "GBP",
      maxPrice: "24000",
      priceUnit: "per_week",
      sort: "price_asc",
    });
    const without = withoutFilter(sorted, "price");
    expect(without.maxPrice).toBe("");
    expect(without.currency).toBe("GBP");
    expect(without.sort).toBe("price_asc");
    expect(
      parseSearch(Object.fromEntries(params(buildSearchHref(without)))).errors,
    ).toEqual({});
  });

  it("removing the currency takes everything that needs it", () => {
    const without = withoutFilter(
      f({
        currency: "GBP",
        minPrice: "1",
        maxPrice: "2",
        priceUnit: "per_week",
        sort: "price_desc",
      }),
      "currency",
    );
    expect(without).toEqual(EMPTY_FILTERS);
  });

  it("falls back to the raw value for an unknown country or city", () => {
    const chips = buildActiveFilters(
      f({ country: "zz", city: "nowhere" }),
      context,
      "en",
    );
    expect(chips.map((chip) => chip.label)).toEqual(["ZZ", "nowhere"]);
  });

  it("scopes a city to the chosen country", () => {
    const chips = buildActiveFilters(
      f({ country: "gb", city: "london" }),
      context,
      "en",
    );
    expect(chips[1]?.label).toBe("London");
  });
});

describe("buildSearchQuery", () => {
  it("is stable: the same search is the same string", () => {
    expect(buildSearchQuery(f({ country: "gb", name: "x" }))).toBe(
      buildSearchQuery(f({ name: "x", country: "gb" })),
    );
  });

  it("encodes what needs it", () => {
    expect(buildSearchHref(f({ name: "a&b=c d" }))).toBe(
      "/schools?name=a%26b%3Dc+d",
    );
  });
});
