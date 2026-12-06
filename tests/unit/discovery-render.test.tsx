import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ActiveFilters } from "@/components/discovery/ActiveFilters";
import { FilterForm } from "@/components/discovery/FilterForm";
import { FilterPanel } from "@/components/discovery/FilterPanel";
import { ResultsHeader } from "@/components/discovery/ResultsHeader";
import { SchoolList } from "@/components/discovery/SchoolList";
import {
  EMPTY_FILTERS,
  buildActiveFilters,
  type FilterValues,
} from "@/components/discovery/search-filters";
import {
  DISCOVERY_COPY,
  fieldErrorText,
} from "@/components/discovery/search-copy";
import type { CountryOption } from "@/server/services/destinations.types";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { checkString } from "./arabic-style-check";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const countries: CountryOption[] = [
  {
    code: "gb",
    nameEn: "United Kingdom",
    nameAr: "المملكة المتحدة",
    slug: "united-kingdom",
    schoolCount: 5,
    currencies: ["GBP", "SAR"],
    cities: [
      {
        id: "1",
        nameEn: "London",
        nameAr: "لندن",
        slug: "london",
        schoolCount: 3,
      },
      {
        id: "2",
        nameEn: "Oxford",
        nameAr: "أكسفورد",
        slug: "oxford",
        schoolCount: 2,
      },
    ],
  },
  {
    code: "ae",
    nameEn: "United Arab Emirates",
    nameAr: "الإمارات",
    slug: "uae",
    schoolCount: 2,
    currencies: ["AED"],
    cities: [
      {
        id: "3",
        nameEn: "Dubai",
        nameAr: "دبي",
        slug: "dubai",
        schoolCount: 2,
      },
    ],
  },
];

const f = (patch: Partial<FilterValues> = {}): FilterValues => ({
  ...EMPTY_FILTERS,
  ...patch,
});

const baseProps = (over: Record<string, unknown> = {}) => ({
  formId: "form-1",
  values: f(),
  priceBoxes: { min: "", max: "" },
  serverErrors: {},
  countries,
  currencies: ["AED", "GBP", "SAR"],
  courseTypes: ["general_english", "ielts_preparation"],
  locale: "en" as const,
  onApply: () => {},
  ...over,
});

describe("FilterForm", () => {
  it("is a real GET form to /schools, so it works without JavaScript", () => {
    const html = renderToStaticMarkup(<FilterForm {...baseProps()} />);
    expect(html).toMatch(
      /<form[^>]*id="form-1"[^>]*action="\/schools"[^>]*method="get"/,
    );
    // The unit a plain post means; the page drops it with no price.
    expect(html).toContain(
      '<input type="hidden" name="priceUnit" value="per_week"/>',
    );
  });

  it("has every field the brief lists, each named for the URL", () => {
    const html = renderToStaticMarkup(<FilterForm {...baseProps()} />);
    for (const name of [
      "name",
      "country",
      "city",
      "courseType",
      "level",
      "currency",
      "minPriceMajor",
      "maxPriceMajor",
      "minDuration",
      "maxDuration",
    ]) {
      expect(html, name).toContain(`name="${name}"`);
    }
    for (const label of [
      "School name",
      "Destination country",
      "City",
      "Course type",
      "Your English level",
      "Currency",
      "Price per week",
      "Course length",
    ]) {
      expect(html, label).toContain(label);
    }
    // The sort is chosen above the results, not twice: a hidden field only
    // keeps it through Apply.
    expect(html).toContain('<input type="hidden" name="sort" value="name"/>');
    expect(html).not.toContain(">Sort by<");
    // Price boxes are major units; the URL's minor-unit names are never sent.
    expect(html).not.toContain('name="minPrice"');
    expect(html).not.toContain('name="maxPrice"');
  });

  it("offers the course types as one group of radios, with Any", () => {
    const html = renderToStaticMarkup(
      <FilterForm
        {...baseProps({ values: f({ courseType: "ielts_preparation" }) })}
      />,
    );
    const radios = html.match(/<input[^>]*name="courseType"[^>]*>/g) ?? [];
    // Any, then each type.
    expect(radios).toHaveLength(3);
    for (const radio of radios) expect(radio).toContain('type="radio"');
    expect(html).not.toMatch(
      /<input[^>]*type="checkbox"[^>]*name="courseType"/,
    );
    expect(radios[0]).toContain('value=""');
    expect(html).toContain(">Any<");
    // The chosen one is checked, and only it.
    expect(radios.filter((r) => r.includes("checked"))).toHaveLength(1);
    expect(radios[2]).toContain("checked");
  });

  it("accepts a decimal in the price boxes, with a numeric keypad that has a point", () => {
    const html = renderToStaticMarkup(
      <FilterForm {...baseProps({ priceBoxes: { min: "", max: "250.50" } })} />,
    );
    const tag = (name: string) =>
      html.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`))?.[0] ?? "";
    expect(tag("minPriceMajor")).toContain('inputMode="decimal"');
    expect(tag("maxPriceMajor")).toContain('inputMode="decimal"');
    expect(tag("maxPriceMajor")).toContain('value="250.50"');
    // Duration stays whole numbers.
    expect(tag("minDuration")).toContain('inputMode="numeric"');
  });

  it("says what is wrong with a level, a course type and a currency beside the field", () => {
    const html = renderToStaticMarkup(
      <FilterForm
        {...baseProps({
          values: f({ level: "Z9", courseType: "pottery", currency: "GBPX" }),
          serverErrors: {
            level: "levelInvalid",
            courseType: "courseTypeInvalid",
            currency: "currencyInvalid",
          },
        })}
      />,
    );
    expect(html).toContain("That English level is not one we offer");
    expect(html).toContain("That course type is not one we offer");
    expect(html).toContain("A currency is three letters");
  });

  it("offers every CEFR level and every course type it is given", () => {
    const html = renderToStaticMarkup(<FilterForm {...baseProps()} />);
    for (const level of ["A1", "A2", "B1", "B2", "C1", "C2"]) {
      expect(html).toContain(`value="${level}"`);
    }
    expect(html).toContain('value="general_english"');
    expect(html).toContain("IELTS Preparation");
  });

  it("lists only the chosen country's cities, and every city grouped when none is", () => {
    const withCountry = renderToStaticMarkup(
      <FilterForm {...baseProps({ values: f({ country: "gb" }) })} />,
    );
    expect(withCountry).toContain('value="london"');
    expect(withCountry).toContain('value="oxford"');
    expect(withCountry).not.toContain('value="dubai"');
    expect(withCountry).not.toContain("<optgroup");

    const none = renderToStaticMarkup(<FilterForm {...baseProps()} />);
    expect(none).toContain('<optgroup label="United Kingdom"');
    expect(none).toContain('value="dubai"');
  });

  it("offers only the chosen country's currencies", () => {
    const html = renderToStaticMarkup(
      <FilterForm {...baseProps({ values: f({ country: "ae" }) })} />,
    );
    const currencySelect = html.slice(html.indexOf('name="currency"'));
    const options = currencySelect.slice(
      0,
      currencySelect.indexOf("</select>"),
    );
    expect(options).toContain('value="AED"');
    expect(options).not.toContain('value="GBP"');
  });

  it("keeps a currency the country does not list, so a link is not silently altered", () => {
    const html = renderToStaticMarkup(
      <FilterForm
        {...baseProps({ values: f({ country: "ae", currency: "GBP" }) })}
      />,
    );
    expect(html).toMatch(/<option value="GBP" selected/);
  });

  it("keeps the price boxes enabled until a script has run, so no one is locked out", () => {
    const html = renderToStaticMarkup(<FilterForm {...baseProps()} />);
    const price = html.slice(html.indexOf('name="minPriceMajor"'));
    // The attribute, not the word: a field's class list now carries the
    // `disabled:` variants (D-0055), which are styles, not a disabled field.
    expect(price.slice(0, 400)).not.toMatch(/\sdisabled(=|\s|>)/);
  });

  it("shows the server's price error beside the field, marked invalid", () => {
    const html = renderToStaticMarkup(
      <FilterForm
        {...baseProps({
          priceBoxes: { min: "", max: "300" },
          serverErrors: { price: "priceNeedsCurrency" },
        })}
      />,
    );
    expect(html).toContain("Choose a currency to filter by price.");
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('value="300"');
  });

  it("is in Arabic with Arabic names", () => {
    const html = renderToStaticMarkup(
      <FilterForm {...baseProps({ locale: "ar" })} />,
    );
    expect(html).toContain("بلد الدراسة");
    expect(html).toContain("المملكة المتحدة");
    expect(html).toContain("السعر في الأسبوع");
    expect(html).toContain("B1 متوسط");
    expect(html).not.toMatch(/—/);
  });
});

describe("FilterPanel", () => {
  const props = {
    values: f({ country: "gb", level: "B1" }),
    priceBoxes: { min: "", max: "" },
    errors: {},
    countries,
    currencies: ["GBP"],
    courseTypes: ["general_english"],
    locale: "en" as const,
  };

  it("counts the active filters on the phone button", () => {
    const html = renderToStaticMarkup(<FilterPanel {...props} />);
    expect(html).toContain("Filters (2)");
    expect(
      renderToStaticMarkup(<FilterPanel {...props} values={f()} />),
    ).toContain(">Filters<");
  });

  it("is a landmark, with the sheet's footer button tied to the sheet's form", () => {
    const html = renderToStaticMarkup(<FilterPanel {...props} />);
    expect(html).toContain('<aside aria-label="Filters"');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*form="[^"]*-sheet"/);
    expect(html).toContain("Show results");
  });

  it("has the primary action in the sidebar's own footer, tied to its form", () => {
    const html = renderToStaticMarkup(<FilterPanel {...props} />);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*form="[^"]*-desktop"/);
    expect(html).toContain("Apply filters");
    expect(html).toContain('href="/schools"');
  });

  it("gives the sidebar heading an opaque surface and a divider that separates it from the scrolled form", () => {
    const html = renderToStaticMarkup(<FilterPanel {...props} />);
    const heading = html.match(/<h2 class="([^"]*)">Filters<\/h2>/);
    expect(heading).not.toBeNull();
    const tokens = heading![1].split(" ");
    expect(tokens).toContain("bg-surface");
    expect(tokens).toContain("border-b");
    expect(tokens).toContain("border-line");
    // Tokens only: no raw colour on the heading.
    expect(heading![1]).not.toMatch(/#|\[/);
  });

  it("shows the sidebar form without a script, on every screen", () => {
    // Done in the stylesheet with `@media (scripting: none)`, not an inline
    // <style> in a <noscript>: the site's Content-Security-Policy refuses an
    // inline style that has no nonce.
    const html = renderToStaticMarkup(<FilterPanel {...props} />);
    expect(html).not.toContain("<style");
    const css = readFileSync(
      join(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    const block = css.slice(css.indexOf("@media (scripting: none)"));
    expect(block).toMatch(
      /\.bk-filters-desktop\s*\{\s*display:\s*block\s*!important/,
    );
    expect(block).toMatch(
      /\.bk-filters-mobile\s*\{\s*display:\s*none\s*!important/,
    );
  });
});

describe("ActiveFilters", () => {
  const chips = (filters: FilterValues, locale: "en" | "ar" = "en") =>
    buildActiveFilters(
      filters,
      { countries, copy: DISCOVERY_COPY[locale].chips },
      locale,
    );

  it("draws nothing when no filter is on", () => {
    expect(
      renderToStaticMarkup(<ActiveFilters filters={[]} locale="en" />),
    ).toBe("");
  });

  it("makes each chip a link to the same search without it", () => {
    const html = renderToStaticMarkup(
      <ActiveFilters
        filters={chips(f({ country: "gb", city: "london" }))}
        locale="en"
      />,
    );
    expect(html).toContain('href="/schools?city=london"');
    expect(html).toContain('href="/schools?country=gb"');
    expect(html).toContain('aria-label="Remove filter: London"');
    expect(html).toContain('aria-label="Remove filter: United Kingdom"');
  });

  it("offers Clear filters from two filters, not one", () => {
    expect(
      renderToStaticMarkup(
        <ActiveFilters filters={chips(f({ country: "gb" }))} locale="en" />,
      ),
    ).not.toContain("Clear filters");
    expect(
      renderToStaticMarkup(
        <ActiveFilters
          filters={chips(f({ country: "gb", level: "B1" }))}
          locale="en"
        />,
      ),
    ).toContain("Clear filters");
  });

  it("removes a filter's dependants with it, and says so in Arabic", () => {
    const html = renderToStaticMarkup(
      <ActiveFilters
        filters={chips(
          f({
            country: "gb",
            currency: "GBP",
            maxPrice: "24000",
            priceUnit: "per_week",
          }),
          "ar",
        )}
        locale="ar"
      />,
    );
    expect(html).toContain("إزالة الفلتر:");
    expect(html).toContain("مسح الفلاتر");
  });
});

describe("ResultsHeader", () => {
  it("shows the true total and the range, not the page's length", () => {
    const html = renderToStaticMarkup(
      <ResultsHeader
        total={48}
        page={2}
        pageSize={20}
        values={f()}
        locale="en"
      />,
    );
    expect(html).toContain("48 schools");
    expect(html).toContain("Showing 21–40");
  });

  it("hides the range when everything fits on one page", () => {
    const html = renderToStaticMarkup(
      <ResultsHeader
        total={5}
        page={1}
        pageSize={20}
        values={f()}
        locale="en"
      />,
    );
    expect(html).toContain("5 schools");
    expect(html).not.toContain("Showing");
    expect(
      renderToStaticMarkup(
        <ResultsHeader
          total={20}
          page={1}
          pageSize={20}
          values={f()}
          locale="en"
        />,
      ),
    ).not.toContain("Showing");
    expect(
      renderToStaticMarkup(
        <ResultsHeader
          total={21}
          page={1}
          pageSize={20}
          values={f()}
          locale="en"
        />,
      ),
    ).toContain("Showing 1–20");
  });

  it("does not make its own live region: the page keeps one that persists", () => {
    const html = renderToStaticMarkup(
      <ResultsHeader
        total={5}
        page={1}
        pageSize={20}
        values={f()}
        locale="en"
      />,
    );
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain("aria-live");
  });

  it("clips the range on the last page and singularises one school", () => {
    expect(
      renderToStaticMarkup(
        <ResultsHeader
          total={45}
          page={3}
          pageSize={20}
          values={f()}
          locale="en"
        />,
      ),
    ).toContain("Showing 41–45");
    const one = renderToStaticMarkup(
      <ResultsHeader
        total={1}
        page={1}
        pageSize={20}
        values={f()}
        locale="en"
      />,
    );
    expect(one).toContain("1 school<");
    // One page: "Showing 1" under "1 school" says nothing, so it is not there.
    expect(one).not.toContain("Showing");
  });

  it("says why price sorting is unavailable, tied to the sort select, until a currency is chosen", () => {
    const html = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={1}
        pageSize={20}
        values={f()}
        locale="en"
      />,
    );
    const hint = DISCOVERY_COPY.en.results.sortNeedsCurrencyHint;
    expect(hint).toBe("Price sorting needs a currency. Choose one in Filters.");
    expect(html).toContain(hint);
    const describedBy = html.match(
      /<select[^>]*aria-describedby="([^"]+)"/,
    )?.[1];
    expect(describedBy).toBeTruthy();
    expect(html).toMatch(new RegExp(`id="${describedBy}"[^>]*>${hint}<`));
    // The money rule is unchanged: the price options stay disabled.
    expect(html).toMatch(/<option value="price_asc" disabled/);
  });

  it("drops the sort hint once a currency is chosen", () => {
    const html = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={1}
        pageSize={20}
        values={f({ currency: "GBP" })}
        locale="en"
      />,
    );
    expect(html).not.toContain(DISCOVERY_COPY.en.results.sortNeedsCurrencyHint);
    expect(html).not.toMatch(/<select[^>]*aria-describedby/);
    expect(html).not.toMatch(/<option value="price_asc" disabled/);
  });

  it("says it in Arabic in the project's voice", () => {
    const hint = DISCOVERY_COPY.ar.results.sortNeedsCurrencyHint;
    expect(
      checkString("src/components/discovery/search-copy.ts", hint),
    ).toBeNull();
    expect(hint).not.toMatch(/[A-Za-z0-9٠-٩]/);
    const html = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={1}
        pageSize={20}
        values={f()}
        locale="ar"
      />,
    );
    expect(html).toContain(hint);
  });

  it("uses the Arabic count forms", () => {
    const at = (total: number) =>
      renderToStaticMarkup(
        <ResultsHeader
          total={total}
          page={1}
          pageSize={20}
          values={f()}
          locale="ar"
        />,
      );
    expect(at(1)).toContain("معهد واحد");
    expect(at(2)).toContain("معهدان");
    expect(at(5)).toContain("5 معاهد");
    expect(at(48)).toContain("48 معهدًا");
  });

  it("says which currency a price sort uses, and that nothing is converted", () => {
    const html = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={1}
        pageSize={20}
        values={f({ sort: "price_asc", currency: "GBP" })}
        locale="en"
      />,
    );
    expect(html).toMatch(/Sorted by price in GBP/);
    expect(html).toMatch(/never converted between currencies/);
  });

  it("sends the weekly unit with the no-script sort form when a price sort is possible", () => {
    const withCurrency = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={1}
        pageSize={20}
        values={f({ currency: "GBP" })}
        locale="en"
      />,
    );
    // Without it the sort falls back to the lowest price over every unit.
    expect(withCurrency).toContain(
      '<input type="hidden" name="priceUnit" value="per_week"/>',
    );
    // No currency, no price sort possible, no unit.
    const without = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={1}
        pageSize={20}
        values={f()}
        locale="en"
      />,
    );
    expect(without).not.toContain('name="priceUnit"');
    // Not twice when the address already carries it.
    const already = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={1}
        pageSize={20}
        values={f({ currency: "GBP", maxPrice: "1", priceUnit: "per_week" })}
        locale="en"
      />,
    );
    expect(already.match(/name="priceUnit"/g)).toHaveLength(1);
  });

  it("disables the price sorts until there is a currency", () => {
    const html = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={1}
        pageSize={20}
        values={f()}
        locale="en"
      />,
    );
    expect(html).toMatch(/<option value="price_asc" disabled=""/);
    expect(html).toContain("choose a currency first");
    const withCurrency = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={1}
        pageSize={20}
        values={f({ currency: "GBP" })}
        locale="en"
      />,
    );
    expect(withCurrency).not.toMatch(/\sdisabled(=|\s|>)/);
  });

  it("carries the rest of the search as hidden fields for the no-script form", () => {
    const html = renderToStaticMarkup(
      <ResultsHeader
        total={3}
        page={2}
        pageSize={20}
        values={f({ country: "gb", currency: "GBP", sort: "price_asc" })}
        locale="en"
      />,
    );
    expect(html).toContain('<input type="hidden" name="country" value="gb"/>');
    expect(html).toContain(
      '<input type="hidden" name="currency" value="GBP"/>',
    );
    // The sort is the select's, and the page resets.
    expect(html).not.toContain('type="hidden" name="sort"');
    expect(html).not.toContain('name="page"');
  });
});

describe("SchoolList", () => {
  const school = {
    id: "id-1",
    slug: "s-1",
    name: "School One",
    city: { id: "c", nameEn: "London", nameAr: null, slug: "london" },
    country: { code: "gb", nameEn: "United Kingdom", nameAr: null, slug: "uk" },
    summary: null,
    partnerStatus: "public_information",
    checkedOn: null,
    accreditations: [],
    yearFounded: null,
    prices: [{ currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 }],
    activeCourseCount: 1,
    courseTypes: ["general_english"],
    lessonsPerWeek: null,
    minEntryLevel: null,
    ageRange: null,
    weeks: { min: 1, max: null },
    coverImageUrl: null,
    coverImageAlt: null,
  } satisfies SchoolSearchResult;

  it("is a list with one item per school, labelled", () => {
    const html = renderToStaticMarkup(
      <SchoolList schools={[school, { ...school, id: "id-2", slug: "s-2" }]} />,
    );
    expect(html).toContain('aria-label="School results"');
    expect(html.match(/<li data-reveal="true" class="min-w-0">/g)).toHaveLength(
      2,
    );
  });
});

describe("isolated typed text in Arabic", () => {
  it("wraps a typed name in <bdi> so its punctuation stays put", () => {
    const html = renderToStaticMarkup(
      <ActiveFilters
        filters={buildActiveFilters(
          f({ name: "St. Giles.", level: "B1" }),
          { countries, copy: DISCOVERY_COPY.ar.chips },
          "ar",
        )}
        locale="ar"
      />,
    );
    expect(html).toContain("الاسم: <bdi>St. Giles.</bdi>");
    expect(html).toContain("المستوى <bdi>B1</bdi>");
    // The accessible name stays plain text.
    expect(html).toContain('aria-label="إزالة الفلتر: الاسم: St. Giles."');
  });
});

describe("fieldErrorText", () => {
  it("names the real bounds of the chosen currency", () => {
    expect(fieldErrorText("en", "priceInvalid", "GBP")).toBe(
      "Enter an amount between 1 and 10,000,000, with at most 2 decimal places.",
    );
    expect(fieldErrorText("en", "priceInvalid", "JPY")).toBe(
      "Enter a whole number between 1 and 1,000,000,000.",
    );
    expect(fieldErrorText("en", "priceInvalid", "KWD")).toBe(
      "Enter an amount between 1 and 1,000,000, with at most 3 decimal places.",
    );
  });

  it("is in Arabic, with Western digits", () => {
    const text = fieldErrorText("ar", "priceInvalid", "GBP");
    expect(text).toContain("10,000,000");
    // After «بحد أقصى» the dual is oblique and carries no digit: never
    // «2 خانتان عشريتان».
    expect(text).toContain("بحد أقصى خانتين عشريتين");
    expect(text).not.toMatch(/\d خانت/);
    expect(text).not.toMatch(/[٠-٩]/);
  });

  it("writes the decimal places of 0, 1 and 3 decimals in the right Arabic form", () => {
    expect(fieldErrorText("ar", "priceInvalid", "JPY")).toContain(
      "رقمًا صحيحًا",
    );
    expect(fieldErrorText("ar", "priceInvalid", "KWD")).toContain(
      "بحد أقصى 3 خانات عشرية",
    );
  });

  it("is plain text for every other key, in both languages", () => {
    for (const locale of ["en", "ar"] as const) {
      for (const key of [
        "priceNeedsCurrency",
        "priceRange",
        "durationInvalid",
        "durationRange",
        "sortNeedsCurrency",
        "sortInvalid",
        "levelInvalid",
        "courseTypeInvalid",
        "currencyInvalid",
      ] as const) {
        expect(fieldErrorText(locale, key, "GBP").length).toBeGreaterThan(10);
      }
    }
  });
});

describe("the empty-results suggestion in Arabic", () => {
  it("takes the oblique dual as the object of 'see', not the nominative", () => {
    const parts = DISCOVERY_COPY.ar.empty.suggestion(2);
    expect(parts.join("")).toContain("تشوف معهدين");
    expect(parts.join("")).not.toContain("معهدان");
  });
});
