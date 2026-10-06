/**
 * The /schools filter state, and the pure functions that move it between a
 * URL, a form and the search service.
 *
 * No React here, so every rule is unit-tested on its own: a wrong one (a price
 * in the wrong unit, a price with no currency, a page that drops a filter) is
 * a search that silently returns the wrong schools.
 *
 * The URL holds all state. Its parameter names are the search API's own
 * (`GET /api/v1/schools`), so the page hands them to the service with nothing
 * to translate. Money in the URL is integer MINOR units (`maxPrice=30000` is
 * 300.00 GBP); the form works in MAJOR units, and the conversion is done on
 * digit strings with the currency's own exponent, never with a float.
 */
import { MAX_BUDGET_MINOR } from "@/components/home/finder-url";
import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import {
  formatMoney,
  minorUnitExponent,
  toMajorUnitString,
} from "@/lib/format-money";
import type { Locale } from "@/lib/locale";
import { normaliseDigits } from "@/lib/numerals";
import { CEFR_LEVELS, COURSE_TYPES } from "@/server/domain/enums";
import type {
  CityOption,
  CountryOption,
} from "@/server/services/destinations.types";

import { courseTypeLabel } from "./catalog-labels";

export const SORT_ORDERS = ["name", "price_asc", "price_desc"] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** The unit the panel's price fields and the finder's budget mean. */
export const WEEKLY_UNIT = "per_week";

/** The API's own bound on a duration filter, in weeks (school-search.service). */
export const MAX_DURATION_WEEKS = 520;

/**
 * The filter state, named to MIRROR THE SEARCH API. Every field is a string,
 * with "" for "not set", because these round-trip through a URL.
 */
export interface FilterValues {
  /** Matches the school's name. */
  name: string;
  /** ISO 3166-1 alpha-2, lowercase. */
  country: string;
  /** City SLUG. */
  city: string;
  /** One of `COURSE_TYPES`, or "". */
  courseType: string;
  /** The student's current CEFR level, or "". */
  level: string;
  /** ISO 4217. Required by the API for a price bound or a price sort. */
  currency: string;
  /** Integer MINOR units of `currency`, as digits, or "". */
  minPrice: string;
  maxPrice: string;
  /** What the price bounds and a price sort are per. Only sent with them. */
  priceUnit: string;
  /** Whole weeks, or "". */
  minDuration: string;
  maxDuration: string;
  sort: SortOrder;
}

export const EMPTY_FILTERS: FilterValues = {
  name: "",
  country: "",
  city: "",
  courseType: "",
  level: "",
  currency: "",
  minPrice: "",
  maxPrice: "",
  priceUnit: "",
  minDuration: "",
  maxDuration: "",
  sort: "name",
};

export const isPriceSort = (sort: string): boolean =>
  sort === "price_asc" || sort === "price_desc";

/**
 * Query parameters, in the order a canonical URL writes them. `priceUnit` is
 * here as a filter; the two `*Major` names are the form's price fields (see
 * `parseSearch`) and never appear in a canonical URL.
 */
const FILTER_KEYS = [
  "name",
  "country",
  "city",
  "courseType",
  "level",
  "currency",
  "minPrice",
  "maxPrice",
  "priceUnit",
  "minDuration",
  "maxDuration",
  "sort",
] as const;
const FORM_ONLY_KEYS = ["minPriceMajor", "maxPriceMajor"] as const;
const KNOWN_KEYS: readonly string[] = [
  ...FILTER_KEYS,
  ...FORM_ONLY_KEYS,
  "page",
];

export type RawParams = Record<string, string | string[] | undefined>;

/** First value only: `?city=a&city=b` is a malformed request, not a multi-select. */
export function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/** A digit string with Arabic-Indic and Persian digits read as 0-9. */
const digits = (value: string): string => normaliseDigits(value.trim());

// ---------------------------------------------------------------------------
// Money in, money out
// ---------------------------------------------------------------------------

export type AmountKind = "min" | "max";

/**
 * What a price box accepts for a currency: up to `decimals` decimal places (the
 * currency's own exponent: 2 for GBP, 0 for JPY, 3 for KWD) and an amount no
 * larger than the API's ceiling, in MAJOR units.
 */
export function priceBounds(currency: string): {
  decimals: number;
  maxMajor: number;
} {
  const decimals = minorUnitExponent(currency || "GBP");
  return { decimals, maxMajor: Math.floor(MAX_BUDGET_MINOR / 10 ** decimals) };
}

/**
 * A typed amount in MAJOR units to the URL's MINOR units.
 *
 * `empty`: nothing typed (or a minimum of 0, which bounds nothing).
 * `invalid`: not a number, more decimal places than the currency has, a
 * maximum of 0, or above the API's ceiling.
 *
 * Done on digit strings, never floats: the integer digits followed by the
 * fraction padded to the currency's exponent, so "250.5" in GBP is 25050 with
 * nothing rounded. "3,5" is refused (a comma is a thousands separator in one
 * language and a decimal point in another), and so is "250.555" in GBP.
 */
export function amountToMinor(
  raw: string,
  currency: string,
  kind: AmountKind,
): { kind: "empty" } | { kind: "invalid" } | { kind: "ok"; minor: string } {
  // U+066B is the Arabic decimal separator.
  const typed = digits(raw).replace("٫", ".");
  if (typed === "") return { kind: "empty" };
  const match = /^([0-9]+)(?:\.([0-9]+))?$/.exec(typed);
  if (!match || !currency) return { kind: "invalid" };

  const exponent = minorUnitExponent(currency);
  const fraction = match[2] ?? "";
  if (fraction.length > exponent) return { kind: "invalid" };

  const minor = Number(
    `${match[1]}${fraction.padEnd(exponent, "0")}`.replace(/^0+(?=\d)/, ""),
  );
  if (!Number.isSafeInteger(minor) || minor > MAX_BUDGET_MINOR) {
    return { kind: "invalid" };
  }
  if (minor === 0)
    return kind === "min" ? { kind: "empty" } : { kind: "invalid" };
  return { kind: "ok", minor: String(minor) };
}

/**
 * The URL's MINOR units back to the text a price box shows, in MAJOR units:
 * "30000" in GBP is "300". An amount with a fraction keeps it ("250.5") so
 * nothing is silently rounded; the box then refuses it on submit.
 */
export function minorToAmountBox(minor: string, currency: string): string {
  if (!/^[0-9]+$/.test(minor) || !currency) return minor;
  const amount = Number(minor);
  if (!Number.isSafeInteger(amount)) return minor;
  return toMajorUnitString(amount, currency).replace(/\.0+$/, "");
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

export type FieldErrorKey =
  | "priceNeedsCurrency"
  | "priceInvalid"
  | "priceRange"
  | "durationInvalid"
  | "durationRange"
  | "sortNeedsCurrency"
  | "sortInvalid"
  | "levelInvalid"
  | "courseTypeInvalid"
  | "currencyInvalid";

/**
 * The mistakes the page can name itself, per field. A value only the service
 * can judge (a name that is too long, a stray control character) is not here:
 * it reaches the service and comes back as its own English message.
 */
export interface FieldErrors {
  price?: FieldErrorKey;
  duration?: FieldErrorKey;
  level?: FieldErrorKey;
  courseType?: FieldErrorKey;
  currency?: FieldErrorKey;
  sort?: FieldErrorKey;
}

/** In the order the results-area alert lists them. */
export const FIELD_ERROR_ORDER = [
  "price",
  "duration",
  "level",
  "courseType",
  "currency",
  "sort",
] as const satisfies ReadonlyArray<keyof FieldErrors>;

export const hasFieldErrors = (errors: FieldErrors): boolean =>
  FIELD_ERROR_ORDER.some((field) => Boolean(errors[field]));

export interface ParsedSearch {
  filters: FilterValues;
  page: number;
  /** Mistakes the page can name itself, in the person's language. */
  errors: FieldErrors;
  /**
   * What the two price boxes should show, in MAJOR units: the typed text when
   * it could not be converted, so a mistake is corrected in place.
   */
  priceBoxes: { min: string; max: string };
  /**
   * Where the clean address for this search is, when the one asked for is not
   * it (blank fields from a plain form post, price boxes in major units,
   * `page=1`); null when the address already is canonical or the search has a
   * mistake to show.
   */
  canonicalHref: string | null;
}

/**
 * Reads a /schools query string.
 *
 * - Unknown or invalid values are NOT dropped here (except the sort, which has
 *   a fixed list): they reach the service, which rejects them, and the page
 *   shows its invalid-search state rather than silently ignoring a filter.
 * - `minPriceMajor` / `maxPriceMajor` are what a plain (no-JavaScript) form
 *   post sends, in major units; they are converted to the canonical minor-unit
 *   `minPrice` / `maxPrice` and the caller redirects to the clean address.
 */
export function parseSearch(params: RawParams): ParsedSearch {
  const sortRaw = one(params.sort);
  const filters: FilterValues = {
    name: one(params.name).trim(),
    country: one(params.country).trim(),
    city: one(params.city).trim(),
    courseType: one(params.courseType).trim(),
    level: one(params.level).trim(),
    currency: one(params.currency).trim(),
    minPrice: digits(one(params.minPrice)),
    maxPrice: digits(one(params.maxPrice)),
    priceUnit: one(params.priceUnit).trim(),
    minDuration: digits(one(params.minDuration)),
    maxDuration: digits(one(params.maxDuration)),
    sort: (SORT_ORDERS as readonly string[]).includes(sortRaw)
      ? (sortRaw as SortOrder)
      : "name",
  };
  const page = Number.parseInt(one(params.page), 10) || 1;
  const errors: FieldErrors = {};
  const priceBoxes = { min: "", max: "" };

  // The form's price boxes, in major units.
  const sentMajor = FORM_ONLY_KEYS.some((key) => key in params);
  if (sentMajor) {
    const rawMin = one(params.minPriceMajor);
    const rawMax = one(params.maxPriceMajor);
    priceBoxes.min = rawMin;
    priceBoxes.max = rawMax;
    filters.minPrice = "";
    filters.maxPrice = "";

    if (digits(rawMin) !== "" || digits(rawMax) !== "") {
      if (!filters.currency) {
        errors.price = "priceNeedsCurrency";
      } else {
        const min = amountToMinor(rawMin, filters.currency, "min");
        const max = amountToMinor(rawMax, filters.currency, "max");
        if (min.kind === "invalid" || max.kind === "invalid") {
          errors.price = "priceInvalid";
        } else {
          if (min.kind === "ok") filters.minPrice = min.minor;
          if (max.kind === "ok") filters.maxPrice = max.minor;
        }
      }
    }
  } else {
    priceBoxes.min = minorToAmountBox(filters.minPrice, filters.currency);
    priceBoxes.max = minorToAmountBox(filters.maxPrice, filters.currency);
    if ((filters.minPrice || filters.maxPrice) && !filters.currency) {
      errors.price = "priceNeedsCurrency";
    } else if (
      [filters.minPrice, filters.maxPrice].some(
        (value) => value !== "" && !/^[0-9]+$/.test(value),
      )
    ) {
      // A hand-written `maxPrice=12abc`: say so in the visitor's language.
      errors.price = "priceInvalid";
    }
  }

  if (!errors.price && filters.minPrice && filters.maxPrice) {
    if (Number(filters.minPrice) > Number(filters.maxPrice)) {
      errors.price = "priceRange";
    }
  }

  for (const value of [filters.minDuration, filters.maxDuration]) {
    if (value === "") continue;
    const weeks = /^[0-9]+$/.test(value) ? Number(value) : NaN;
    if (!(weeks >= 1 && weeks <= MAX_DURATION_WEEKS)) {
      errors.duration = "durationInvalid";
    }
  }
  if (
    !errors.duration &&
    filters.minDuration &&
    filters.maxDuration &&
    Number(filters.minDuration) > Number(filters.maxDuration)
  ) {
    errors.duration = "durationRange";
  }

  if (sortRaw !== "" && !(SORT_ORDERS as readonly string[]).includes(sortRaw)) {
    errors.sort = "sortInvalid";
  } else if (isPriceSort(filters.sort) && !filters.currency) {
    errors.sort = "sortNeedsCurrency";
  }

  // Values the page knows the whole list of, so it can say which one is wrong.
  if (
    filters.level &&
    !(CEFR_LEVELS as readonly string[]).includes(filters.level)
  ) {
    errors.level = "levelInvalid";
  }
  if (
    filters.courseType &&
    !(COURSE_TYPES as readonly string[]).includes(filters.courseType)
  ) {
    errors.courseType = "courseTypeInvalid";
  }
  if (filters.currency && !/^[A-Za-z]{3}$/.test(filters.currency)) {
    errors.currency = "currencyInvalid";
  }

  // A price (or a price sort) is per week in this UI. The panel always says so
  // with a hidden field; a price from anywhere else that names no unit keeps
  // none, so the API's unit-agnostic default applies.
  const clean = withUnit(filters);

  let canonicalHref: string | null = null;
  if (!hasFieldErrors(errors)) {
    const canonical = new URLSearchParams(buildSearchQuery(clean, page));
    if (!sameEntries(incomingEntries(params), [...canonical.entries()])) {
      canonicalHref = buildSearchHref(clean, page);
    }
  }

  return { filters: clean, page, errors, priceBoxes, canonicalHref };
}

/** A price bound or a price sort is "per something"; nothing else needs a unit. */
function needsUnit(filters: FilterValues): boolean {
  return (
    filters.minPrice !== "" ||
    filters.maxPrice !== "" ||
    isPriceSort(filters.sort)
  );
}

/** `priceUnit` only travels with a price bound or a price sort. */
function withUnit(filters: FilterValues): FilterValues {
  return { ...filters, priceUnit: needsUnit(filters) ? filters.priceUnit : "" };
}

/**
 * The same, with a price (or price sort) made explicitly per week. A unit the
 * address already names is kept: the UI never rewrites what it was given.
 */
export function withWeeklyUnit(filters: FilterValues): FilterValues {
  return {
    ...filters,
    priceUnit: needsUnit(filters) ? filters.priceUnit || WEEKLY_UNIT : "",
  };
}

/** The known parameters the request actually carried, raw first values. */
function incomingEntries(params: RawParams): Array<[string, string]> {
  return KNOWN_KEYS.flatMap((key) =>
    key in params && params[key] !== undefined
      ? ([[key, one(params[key])]] as Array<[string, string]>)
      : [],
  );
}

function sameEntries(
  a: Array<[string, string]>,
  b: Array<[string, string]>,
): boolean {
  if (a.length !== b.length) return false;
  const key = ([k, v]: [string, string]) => `${k}=${v}`;
  const left = a.map(key).sort();
  const right = b.map(key).sort();
  return left.every((entry, index) => entry === right[index]);
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/**
 * Only non-default values reach the URL, so a plain `/schools` stays plain and
 * two routes to the same search produce the same link. Page 1 is implicit.
 */
export function buildSearchQuery(filters: FilterValues, page = 1): string {
  const f = withUnit(filters);
  const query = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = f[key];
    if (value === "" || (key === "sort" && value === "name")) continue;
    query.set(key, value);
  }
  if (page > 1) query.set("page", String(page));
  return query.toString();
}

export function buildSearchHref(filters: FilterValues, page = 1): string {
  const query = buildSearchQuery(filters, page);
  return query ? `/schools?${query}` : "/schools";
}

/**
 * The service takes the API's parameter names and rejects unknown keys under a
 * `.strict()` schema, so empty strings are omitted rather than sent as "".
 * `pageSize` is left to the service's default.
 */
export function toServiceParams(
  filters: FilterValues,
  page: number,
): Record<string, string | number> {
  const params: Record<string, string | number> = { page };
  const query = new URLSearchParams(buildSearchQuery(filters));
  for (const [key, value] of query) params[key] = value;
  return params;
}

/**
 * The filters a submitted form means. Price boxes are in MAJOR units and are
 * converted here; a price (or a price sort) is per week, so the unit is set.
 * Returns the mistakes too, for the form to show before it navigates.
 */
export function filtersFromForm(data: Record<string, string>): {
  filters: FilterValues;
  errors: FieldErrors;
} {
  const parsed = parseSearch({
    ...Object.fromEntries(FILTER_KEYS.map((key) => [key, data[key] ?? ""])),
    // The form works in major units and never carries the minor-unit fields.
    minPrice: undefined,
    maxPrice: undefined,
    minPriceMajor: data.minPriceMajor ?? "",
    maxPriceMajor: data.maxPriceMajor ?? "",
  });
  return { filters: withWeeklyUnit(parsed.filters), errors: parsed.errors };
}

/** The same search in another order; a price sort is per week. */
export function withSort(filters: FilterValues, sort: SortOrder): FilterValues {
  return withWeeklyUnit({ ...filters, sort });
}

// ---------------------------------------------------------------------------
// Active filters
// ---------------------------------------------------------------------------

export type ActiveFilterKey =
  | "name"
  | "country"
  | "city"
  | "courseType"
  | "level"
  | "currency"
  | "price"
  | "duration";

export interface ActiveFilter {
  key: ActiveFilterKey;
  /** Display text: "London", "≤ £240 / week", "4–12 weeks". */
  label: string;
  /** The same search without this filter, back on page 1. */
  href: string;
  /**
   * The part of `label` that is the visitor's own text or an English token
   * (a typed name, "B1", "GBP"). A renderer isolates it (`<bdi>`) so it keeps
   * its own direction inside an Arabic label.
   */
  isolate?: string;
}

/** The same search with one filter taken off (and what depended on it). */
export function withoutFilter(
  filters: FilterValues,
  key: ActiveFilterKey,
): FilterValues {
  const next = { ...filters };
  switch (key) {
    case "name":
      next.name = "";
      break;
    case "country":
      next.country = "";
      break;
    case "city":
      next.city = "";
      break;
    case "courseType":
      next.courseType = "";
      break;
    case "level":
      next.level = "";
      break;
    case "price":
      next.minPrice = "";
      next.maxPrice = "";
      next.priceUnit = "";
      // The currency came with the price; a price SORT still needs it.
      if (!isPriceSort(next.sort)) next.currency = "";
      break;
    case "currency":
      // A price bound or a price sort cannot outlive its currency.
      next.currency = "";
      next.minPrice = "";
      next.maxPrice = "";
      next.priceUnit = "";
      if (isPriceSort(next.sort)) next.sort = "name";
      break;
    case "duration":
      next.minDuration = "";
      next.maxDuration = "";
      break;
  }
  return next;
}

const isMinor = (value: string): boolean => /^[0-9]+$/.test(value);

/**
 * A price bound that can be shown: digits only. A hand-written `maxPrice=12abc`
 * is not a price, and a chip for it would read "≤ Price on request".
 */
export const hasPrice = (filters: FilterValues): boolean =>
  isMinor(filters.minPrice) || isMinor(filters.maxPrice);

export const hasDuration = (filters: FilterValues): boolean =>
  filters.minDuration !== "" || filters.maxDuration !== "";

/** Which filters are on, in the order the panel lists them. */
export function activeFilterKeys(filters: FilterValues): ActiveFilterKey[] {
  const keys: ActiveFilterKey[] = [];
  if (filters.name) keys.push("name");
  if (filters.country) keys.push("country");
  if (filters.city) keys.push("city");
  if (filters.courseType) keys.push("courseType");
  if (filters.level) keys.push("level");
  if (hasPrice(filters)) keys.push("price");
  // With a price, the currency is part of that chip. Alone, it is a filter.
  else if (filters.currency) keys.push("currency");
  if (hasDuration(filters)) keys.push("duration");
  return keys;
}

export const countActiveFilters = (filters: FilterValues): number =>
  activeFilterKeys(filters).length;

function localised(
  locale: Locale,
  en: string | null,
  ar: string | null,
): string | null {
  return locale === "ar" ? (ar ?? en) : (en ?? ar);
}

export function findCity(
  countries: readonly CountryOption[],
  slug: string,
  countryCode = "",
): CityOption | undefined {
  const pool = countryCode
    ? countries.filter((c) => c.code === countryCode.toLowerCase())
    : countries;
  for (const country of pool) {
    const city = country.cities.find((c) => c.slug === slug.toLowerCase());
    if (city) return city;
  }
  return undefined;
}

const PRICE_UNIT_WORD: Record<Locale, Record<string, string>> = {
  en: {
    per_week: " / week",
    per_course: " / course",
    per_night: " / night",
  },
  ar: {
    per_week: " / أسبوع",
    per_course: " / دورة",
    per_night: " / ليلة",
  },
};

/** "≤ £240 / week", "≥ £100 / week", "£100–£240 / week". */
export function priceLabel(filters: FilterValues, locale: Locale): string {
  const money = (minor: string) =>
    formatMoney(Number(minor), filters.currency, locale, {
      trimWholeAmounts: true,
    });
  const unit = PRICE_UNIT_WORD[locale][filters.priceUnit] ?? "";
  const minPrice = isMinor(filters.minPrice) ? filters.minPrice : "";
  const maxPrice = isMinor(filters.maxPrice) ? filters.maxPrice : "";
  if (minPrice && maxPrice) {
    return `${money(minPrice)} – ${money(maxPrice)}${unit}`;
  }
  if (maxPrice) {
    return locale === "ar"
      ? `حتى ${money(maxPrice)}${unit}`
      : `≤ ${money(maxPrice)}${unit}`;
  }
  return locale === "ar"
    ? `من ${money(minPrice)}${unit}`
    : `≥ ${money(minPrice)}${unit}`;
}

/** "4–12 weeks", "Up to 12 weeks", "At least 4 weeks". */
export function durationLabel(filters: FilterValues, locale: Locale): string {
  const { minDuration, maxDuration } = filters;
  if (locale === "ar") {
    if (minDuration && maxDuration) {
      return `من ${minDuration} إلى ${arabicCount(Number(maxDuration), ARABIC_NOUNS.week, { oblique: true })}`;
    }
    if (maxDuration)
      return `حتى ${arabicCount(Number(maxDuration), ARABIC_NOUNS.week, { oblique: true })}`;
    return `${arabicCount(Number(minDuration), ARABIC_NOUNS.week)} على الأقل`;
  }
  const weeks = (n: string) => (n === "1" ? "1 week" : `${n} weeks`);
  if (minDuration && maxDuration) {
    return minDuration === maxDuration
      ? weeks(minDuration)
      : `${minDuration}–${weeks(maxDuration)}`;
  }
  if (maxDuration) return `Up to ${weeks(maxDuration)}`;
  return `At least ${weeks(minDuration)}`;
}

export interface FilterLabelContext {
  countries: readonly CountryOption[];
  copy: {
    name: (value: string) => string;
    level: (value: string) => string;
    currency: (value: string) => string;
  };
}

/**
 * The chips above the results: one per active filter, with a display name
 * (not a slug or a code) and a link that is this search without it.
 */
export function buildActiveFilters(
  filters: FilterValues,
  context: FilterLabelContext,
  locale: Locale,
): ActiveFilter[] {
  const isAr = locale === "ar";
  return activeFilterKeys(filters).map((key) => {
    let label: string;
    let isolate: string | undefined;
    switch (key) {
      case "name":
        label = context.copy.name(filters.name);
        isolate = filters.name;
        break;
      case "country": {
        const country = context.countries.find(
          (c) => c.code === filters.country.toLowerCase(),
        );
        label = country
          ? (localised(locale, country.nameEn, country.nameAr) ??
            filters.country)
          : filters.country.toUpperCase();
        break;
      }
      case "city": {
        const city = findCity(context.countries, filters.city, filters.country);
        label = city
          ? (localised(locale, city.nameEn, city.nameAr) ?? filters.city)
          : filters.city;
        break;
      }
      case "courseType":
        label = courseTypeLabel(filters.courseType, isAr);
        break;
      case "level":
        label = context.copy.level(filters.level);
        isolate = filters.level;
        break;
      case "currency":
        isolate = filters.currency.toUpperCase();
        label = context.copy.currency(isolate);
        break;
      case "price":
        label = priceLabel(filters, locale);
        break;
      case "duration":
        label = durationLabel(filters, locale);
        break;
    }
    // `withWeeklyUnit`: what remains may still be a price sort (or a price),
    // which is per week; dropping the unit would make the sort fall back to
    // the lowest price over every unit.
    return {
      key,
      label,
      href: buildSearchHref(withWeeklyUnit(withoutFilter(filters, key))),
      ...(isolate ? { isolate } : {}),
    };
  });
}
