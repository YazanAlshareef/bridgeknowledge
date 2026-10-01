import { minorUnitExponent } from "@/lib/format-money";
import { normaliseDigits } from "@/lib/numerals";

/**
 * The guided finder's answers, and the pure function that turns them into a
 * `/schools` URL.
 *
 * Kept free of React so it is unit-tested on its own: the URL is the whole
 * output of the finder, and a wrong one (a price in the wrong unit, a price
 * with no currency) is a search that silently returns the wrong schools.
 */

/** The length choices, as the weeks range they mean. */
export const LENGTH_CHOICES = ["any", "short", "medium", "long"] as const;
export type LengthChoice = (typeof LENGTH_CHOICES)[number];

/**
 * A length choice as `minDuration` / `maxDuration` (weeks), the search API's
 * own parameters. A course matches `maxDuration=4` when it can be as short as
 * 4 weeks, and `minDuration=13` when it can run to 13 weeks or more.
 */
export const LENGTH_WEEKS: Record<
  LengthChoice,
  { minDuration?: number; maxDuration?: number }
> = {
  any: {},
  short: { maxDuration: 4 },
  medium: { minDuration: 5, maxDuration: 12 },
  long: { minDuration: 13 },
};

/**
 * The API's own ceiling on `maxPrice`, in minor units (school-search.service).
 * Repeated here because that module imports the database and a client bundle
 * must not; the finder refuses anything above it so the link it builds is
 * never one the API would reject.
 */
export const MAX_BUDGET_MINOR = 1_000_000_000;

export interface FinderAnswers {
  /** A course type value, or "" for "not sure". */
  courseType: string;
  /** An ISO 3166-1 alpha-2 country code (lowercase), or "" for "not sure". */
  country: string;
  /** ISO 4217 code of the budget currency. Only used when `budget` is set. */
  currency: string;
  /**
   * The most per week, in MAJOR units, as the person typed it. "" means no
   * budget. Digits only (Arabic-Indic digits are read as digits).
   */
  budget: string;
  length: LengthChoice;
}

export const EMPTY_ANSWERS: FinderAnswers = {
  courseType: "",
  country: "",
  currency: "",
  budget: "",
  length: "any",
};

/**
 * `budget` in MAJOR units to integer MINOR units, or `null` when it is empty,
 * not a whole number, zero, or above the API's ceiling.
 *
 * Done on digit strings, never floats: the amount is the typed digits followed
 * by as many zeros as the currency has decimal places (2 for GBP, 0 for JPY,
 * 3 for KWD), so there is no rounding to go wrong. Whole major units only:
 * "300.50" is refused rather than rounded.
 */
export function budgetToMinorUnits(
  budget: string,
  currency: string,
): number | null {
  const digits = normaliseDigits(budget).trim();
  if (!/^[0-9]+$/.test(digits) || !currency) return null;

  const exponent = minorUnitExponent(currency);
  const minor = Number(
    `${digits.replace(/^0+(?=\d)/, "")}${"0".repeat(exponent)}`,
  );
  if (!Number.isSafeInteger(minor) || minor < 1 || minor > MAX_BUDGET_MINOR) {
    return null;
  }
  return minor;
}

/** Is the typed budget acceptable? Empty is fine (it means "no budget"). */
export function isBudgetValid(budget: string, currency: string): boolean {
  return (
    budget.trim() === "" ||
    (currency !== "" && budgetToMinorUnits(budget, currency) !== null)
  );
}

/**
 * The `/schools` URL for a set of answers. Empty answers are omitted, so
 * "not sure" leaves a filter off rather than sending `country=`.
 *
 * `priceUnit=per_week` goes with every price, for the reason above.
 *
 * `currency` is added if and only if a price is: the search API rejects a
 * price with no currency, and a currency with no price would quietly narrow
 * the results to schools that bill in it, which nobody asked for. An invalid
 * budget adds neither.
 */
export function buildFinderUrl(answers: FinderAnswers): string {
  const params = new URLSearchParams();
  if (answers.courseType) params.set("courseType", answers.courseType);
  if (answers.country) params.set("country", answers.country);

  const maxPrice = budgetToMinorUnits(answers.budget, answers.currency);
  if (maxPrice !== null) {
    params.set("currency", answers.currency.toUpperCase());
    params.set("maxPrice", String(maxPrice));
    // The budget is "per week". Without the unit the API compares the amount
    // with every course's price, whether that is per week or per course.
    params.set("priceUnit", "per_week");
  }

  const weeks = LENGTH_WEEKS[answers.length];
  if (weeks.minDuration !== undefined) {
    params.set("minDuration", String(weeks.minDuration));
  }
  if (weeks.maxDuration !== undefined) {
    params.set("maxDuration", String(weeks.maxDuration));
  }

  const query = params.toString();
  return query ? `/schools?${query}` : "/schools";
}

export type FinderStepKey = "goal" | "destination" | "budget" | "length";

/**
 * The questions the finder asks, in order, for a catalogue: one with no course
 * types has no goal question, and so on; length is always asked. The section
 * heading and the finder both count from this, so "four questions" is never
 * written where there are three.
 */
export function finderStepKeys(options: {
  courseTypes: number;
  countries: number;
  currencies: number;
}): FinderStepKey[] {
  return [
    ...(options.courseTypes > 0 ? (["goal"] as const) : []),
    ...(options.countries > 0 ? (["destination"] as const) : []),
    ...(options.currencies > 0 ? (["budget"] as const) : []),
    "length",
  ];
}

/**
 * The currency to start the budget question on. A budget with no currency is
 * refused by the search API, and a currency the chosen country's schools do not
 * bill in returns nothing, so the default comes from the country: its first
 * billing currency, or "" (the person must choose) when no country is chosen.
 */
export function defaultCurrency(countryCurrencies: readonly string[]): string {
  return countryCurrencies[0] ?? "";
}
