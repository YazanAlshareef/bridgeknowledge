/**
 * The course quote: tuition for the weeks chosen plus the one-off enrolment
 * fee, in the course's own currency.
 *
 * One pure function, used by `ApplicationService.create` (which captures the
 * figure on the application) AND by the course page (which shows it live), so
 * the number a family sees while choosing weeks is the number the server
 * stores. There is no second implementation to drift from.
 *
 * Money is integer minor units and an ISO 4217 code (D-0005). Every amount is
 * checked to be a safe integer and every product and sum is checked before it
 * is returned: a float, or a figure past `Number.MAX_SAFE_INTEGER`, throws
 * instead of being rounded into a wrong price. Nothing is converted between
 * currencies, and accommodation is not part of a quote (it is paid to the
 * school).
 *
 * Pure: no I/O and no framework imports, so the browser may import it.
 */

import type { PriceBasis } from "@/server/domain/catalogue";
import type { PriceUnit } from "@/server/domain/enums";

/**
 * The largest total an application can store: `applications.quoted_total_minor`
 * is a Postgres `integer`. A quote past it would otherwise fail inside the
 * insert as a 500; refusing it here makes it a 422 with a reason.
 */
export const MAX_QUOTE_MINOR = 2_147_483_647;

/**
 * The most weeks an application can record: `applications.duration_weeks` is a
 * Postgres `integer`. Past it the insert would fail inside the database (a
 * 500), even on a course with no upper limit whose total still fits, so the
 * quote refuses it first, as weeks out of range.
 */
export const MAX_WEEKS = 2_147_483_647;

export type QuoteErrorCode =
  | "weeks_required"
  | "weeks_not_integer"
  | "weeks_out_of_range"
  | "amount_invalid"
  /** The course's price unit is not one a course can be quoted in (a data fault). */
  | "unit_unsupported"
  /** The course's own min/max weeks are not usable (a data fault). */
  | "limits_invalid"
  | "overflow";

/** A quote that cannot be computed, with a stable code the UI can localise. */
export class QuoteError extends Error {
  readonly code: QuoteErrorCode;
  /** The course's limits as given, so a client can say what was allowed. */
  readonly minWeeks: number | null;
  readonly maxWeeks: number | null;

  constructor(
    code: QuoteErrorCode,
    message: string,
    limits?: { minWeeks: number; maxWeeks: number | null },
  ) {
    super(message);
    this.name = "QuoteError";
    this.code = code;
    this.minWeeks =
      limits && Number.isSafeInteger(limits.minWeeks) ? limits.minWeeks : null;
    this.maxWeeks =
      limits && Number.isSafeInteger(limits.maxWeeks)
        ? (limits.maxWeeks as number)
        : null;
  }
}

export interface QuoteInput {
  priceAmountMinor: number;
  priceCurrency: string;
  priceUnit: PriceUnit;
  enrolmentFeeMinor: number;
  /** False = the school has not published a fee; `enrolmentFeeMinor` is then 0 and means "unknown". Absent = published. */
  enrolmentFeePublished?: boolean;
  /** Null only for a price that is not per week. */
  weeks: number | null;
  minWeeks: number;
  /** Null means the course has no upper limit. */
  maxWeeks: number | null;
  /** What `priceAmountMinor` means. Absent/null = a legacy price, treated as exact. */
  priceBasis?: PriceBasis | null;
  /**
   * The school's weekly ladder (D-0064). A tier applies from `fromWeeks` until
   * the next tier starts. When present it, not `priceAmountMinor`, sets the
   * weekly rate.
   */
  priceTiers?: readonly { fromWeeks: number; priceMinor: number }[];
  /**
   * A reduced weekly price that replaces the list price while it runs (the end
   * date is inclusive). Ignored when a ladder applies: how a promotion
   * combines with tiers is not recorded, so it is not guessed.
   */
  promoPriceMinor?: number | null;
  promoEndsOn?: string | null;
  /** Today as YYYY-MM-DD, UTC. Injectable for tests; defaults to the clock. */
  today?: string;
}

export interface Quote {
  tuitionMinor: number;
  enrolmentFeeMinor: number;
  totalMinor: number;
  currency: string;
  /** The weeks the quote was computed for; null for a per-course price with none. */
  weeks: number | null;
  priceUnit: PriceUnit;
  /**
   * True when the figure is a guide, not the school's price: a 'from' or
   * 'estimate' price with no ladder that settles it. An indicative quote must
   * never be stored or shown as an exact total.
   */
  indicative: boolean;
  /** False: the total leaves out an enrolment fee the school has not published. */
  enrolmentFeePublished: boolean;
}

const isAmount = (value: number): boolean =>
  Number.isSafeInteger(value) && value >= 0;

/** The allowed weeks as words, for an error message. */
export function weeksRangeText(min: number, max: number | null): string {
  if (max === null) return `${min} or more`;
  return min === max ? `${min}` : `${min} to ${max}`;
}

export function computeQuote(input: QuoteInput): Quote {
  const {
    priceAmountMinor,
    priceCurrency,
    priceUnit,
    enrolmentFeeMinor,
    weeks,
    minWeeks,
    maxWeeks,
  } = input;

  const limits = { minWeeks, maxWeeks };
  if (priceUnit !== "per_week" && priceUnit !== "per_course") {
    throw new QuoteError(
      "unit_unsupported",
      "This course is priced in a unit that cannot be quoted.",
      limits,
    );
  }
  // The limits come from the catalogue, not from the person, but a null,
  // NaN or inverted pair would turn every comparison below into a quiet
  // "in range". Refuse them as the data fault they are.
  if (
    !Number.isSafeInteger(minWeeks) ||
    minWeeks < 1 ||
    (maxWeeks !== null &&
      (!Number.isSafeInteger(maxWeeks) || maxWeeks < minWeeks))
  ) {
    throw new QuoteError(
      "limits_invalid",
      "This course's length limits are not usable.",
      limits,
    );
  }
  if (!isAmount(priceAmountMinor) || !isAmount(enrolmentFeeMinor)) {
    throw new QuoteError(
      "amount_invalid",
      "Prices are whole numbers of the currency's minor unit.",
      limits,
    );
  }

  if (weeks === null) {
    if (priceUnit === "per_week") {
      throw new QuoteError(
        "weeks_required",
        `Choose the number of weeks (${weeksRangeText(minWeeks, maxWeeks)}).`,
        limits,
      );
    }
  } else {
    if (!Number.isInteger(weeks)) {
      throw new QuoteError(
        "weeks_not_integer",
        "The number of weeks must be a whole number.",
        limits,
      );
    }
    if (weeks > MAX_WEEKS) {
      throw new QuoteError(
        "weeks_out_of_range",
        "That many weeks cannot be recorded.",
        limits,
      );
    }
    if (weeks < minWeeks || (maxWeeks !== null && weeks > maxWeeks)) {
      throw new QuoteError(
        "weeks_out_of_range",
        `This course runs ${weeksRangeText(minWeeks, maxWeeks)} weeks; ${weeks} is outside that.`,
        limits,
      );
    }
  }

  // The weekly rate: the ladder's tier for these weeks, else a running
  // promotion, else the list price.
  const tiers = [...(input.priceTiers ?? [])].sort(
    (a, b) => a.fromWeeks - b.fromWeeks,
  );
  const tier =
    priceUnit === "per_week" && weeks !== null
      ? tiers.filter((t) => t.fromWeeks <= weeks).at(-1)
      : undefined;
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const promoRunning =
    input.promoPriceMinor != null &&
    input.promoEndsOn != null &&
    input.promoEndsOn >= today;
  const rateMinor = tier
    ? tier.priceMinor
    : promoRunning && tiers.length === 0
      ? (input.promoPriceMinor as number)
      : priceAmountMinor;
  if (!isAmount(rateMinor)) {
    throw new QuoteError(
      "amount_invalid",
      "Prices are whole numbers of the currency's minor unit.",
      limits,
    );
  }
  const tuitionMinor =
    priceUnit === "per_week" && weeks !== null ? rateMinor * weeks : rateMinor;
  const totalMinor = tuitionMinor + enrolmentFeeMinor;

  // Checked after the arithmetic: a product past 2^53 is already imprecise,
  // so it is not safe, and a safe one may still not fit the column.
  if (
    !Number.isSafeInteger(tuitionMinor) ||
    !Number.isSafeInteger(totalMinor) ||
    totalMinor < 0 ||
    totalMinor > MAX_QUOTE_MINOR
  ) {
    throw new QuoteError(
      "overflow",
      "That quote is too large to record.",
      limits,
    );
  }

  return {
    tuitionMinor,
    enrolmentFeeMinor,
    totalMinor,
    currency: priceCurrency,
    weeks,
    priceUnit,
    enrolmentFeePublished: input.enrolmentFeePublished !== false,
    indicative:
      input.enrolmentFeePublished === false ||
      input.priceBasis === "estimate" ||
      (input.priceBasis === "from" && tier === undefined),
  };
}
