import { parseWholeNumber } from "@/lib/numerals";
import type { PriceUnit } from "@/server/domain/enums";
import { computeQuote, QuoteError, type Quote } from "@/server/domain/quote";
import type { CourseSummary } from "@/server/services/school-search.types";

/**
 * The pure rules of the course page: its address, the weeks a visitor types,
 * the quote that follows, and the choice carried through sign in. No React,
 * so each is tested on its own and the page, the sidebar card and the phone
 * sheet cannot read the same input three ways.
 */

/** A course's own page. */
export function courseHref(schoolSlug: string, courseSlug: string): string {
  return `/schools/${schoolSlug}/courses/${courseSlug}`;
}

/** Longest length a field will read: no course runs a thousand weeks. */
const MAX_WEEKS_DIGITS = 3;

/**
 * Whole weeks from what was typed (Western, Arabic-Indic or Persian digits),
 * or null for anything else: empty, a decimal, a sign, an exponent, too long.
 */
export function parseWeeksInput(text: string): number | null {
  const parsed = parseWholeNumber(text);
  if (parsed === null) return null;
  return String(parsed).length > MAX_WEEKS_DIGITS ? null : parsed;
}

/** Whether what was typed (any digit set) is exactly `n` weeks. */
export function weeksMatch(text: string, n: number): boolean {
  return parseWeeksInput(text) === n;
}

type CourseQuoteFields = Pick<
  CourseSummary,
  | "priceAmountMinor"
  | "priceCurrency"
  | "priceUnit"
  | "enrolmentFeeMinor"
  | "enrolmentFeePublished"
  | "minWeeks"
  | "maxWeeks"
  | "priceBasis"
  | "priceTiers"
  | "promo"
>;

export type QuoteForInput =
  | { ok: true; quote: Quote }
  | { ok: false; reason: "invalid" | "out_of_range" | "unavailable" };

/**
 * The quote for the weeks typed, by the same `computeQuote` the server runs
 * when the application is submitted. A reason (not a message) comes back when
 * there is no quote, so the page words it in the visitor's language.
 */
export function quoteForInput(
  course: CourseQuoteFields,
  weeksText: string,
): QuoteForInput {
  const weeks = parseWeeksInput(weeksText);
  if (weeks === null) return { ok: false, reason: "invalid" };
  try {
    return {
      ok: true,
      quote: computeQuote({
        priceAmountMinor: course.priceAmountMinor,
        priceCurrency: course.priceCurrency,
        // Typed loosely at the API boundary; computeQuote refuses any unit
        // that is not per week or per course.
        priceUnit: course.priceUnit as PriceUnit,
        enrolmentFeeMinor: course.enrolmentFeeMinor,
        enrolmentFeePublished: course.enrolmentFeePublished,
        weeks,
        minWeeks: course.minWeeks,
        maxWeeks: course.maxWeeks,
        priceBasis: course.priceBasis,
        priceTiers: course.priceTiers,
        promoPriceMinor: course.promo?.priceMinor ?? null,
        promoEndsOn: course.promo?.endsOn ?? null,
      }),
    };
  } catch (error) {
    if (error instanceof QuoteError) {
      return {
        ok: false,
        reason:
          error.code === "weeks_out_of_range" ? "out_of_range" : "unavailable",
      };
    }
    throw error;
  }
}

const COMMON_WEEKS = [1, 2, 4, 8, 12, 24] as const;

/**
 * Quick choices for the weeks field: the course's minimum, then the common
 * lengths that fall inside its limits, and its maximum when it is short enough
 * to be a sensible choice. At most six, so the row stays one or two lines.
 */
export function weeksPresets(
  course: Pick<CourseSummary, "minWeeks" | "maxWeeks">,
): number[] {
  const { minWeeks, maxWeeks } = course;
  const inside = COMMON_WEEKS.filter(
    (n) => n >= minWeeks && (maxWeeks === null || n <= maxWeeks),
  );
  const picks = new Set<number>([minWeeks, ...inside]);
  if (maxWeeks !== null && maxWeeks <= 24) picks.add(maxWeeks);
  return [...picks].sort((a, b) => a - b).slice(0, 6);
}

/** What a visitor had chosen on a course page, as text a URL can carry. */
export interface CourseApplyChoice {
  weeks: string;
  accommodationId: string;
}

export interface ParsedCourseApplyChoice extends CourseApplyChoice {
  /** Whether the apply sheet should reopen (`apply=1`). */
  open: boolean;
}

type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/**
 * The choice carried back from sign in (`?weeks=&accommodation=&apply=1`),
 * checked against THIS course and its school. Weeks count only inside the
 * course's limits; an accommodation id that is not one of the school's
 * published ones (a stale link, another school's) is dropped. Nothing here is
 * a price: the server works the quote out from the course and the weeks.
 */
export function parseCourseApplyChoice(
  params: SearchParams,
  page: {
    course: Pick<CourseSummary, "minWeeks" | "maxWeeks">;
    accommodations: readonly { id: string }[];
  },
): ParsedCourseApplyChoice {
  const raw = first(params.weeks);
  const weeks = raw !== undefined && /^\d{1,3}$/.test(raw) ? Number(raw) : null;
  const weeksOk =
    weeks !== null &&
    weeks >= page.course.minWeeks &&
    (page.course.maxWeeks === null || weeks <= page.course.maxWeeks);
  const accommodation = page.accommodations.find(
    (a) => a.id === first(params.accommodation),
  );

  return {
    weeks: weeksOk ? String(weeks) : "",
    accommodationId: accommodation?.id ?? "",
    open: first(params.apply) === "1",
  };
}

/** The page to come back to after signing in: this course, the choice, `apply=1`. */
export function courseApplyReturnPath(
  schoolSlug: string,
  courseSlug: string,
  choice: CourseApplyChoice,
): string {
  const query = new URLSearchParams();
  // Weeks typed with Arabic-Indic or Persian digits ("٨") are the same weeks
  // as "8"; the address carries them in Western digits, which is also all the
  // page reads back.
  const weeks = parseWeeksInput(choice.weeks);
  if (weeks !== null) query.set("weeks", String(weeks));
  if (choice.accommodationId)
    query.set("accommodation", choice.accommodationId);
  query.set("apply", "1");
  return `${courseHref(schoolSlug, courseSlug)}?${query.toString()}`;
}
