import { PriceTag } from "@/components/ui/price-tag";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import { direction, type Locale } from "@/lib/locale";
import type { Quote } from "@/server/domain/quote";
import type {
  AccommodationSummary,
  CourseSummary,
} from "@/server/services/school-search.types";

import { COURSE_COPY } from "./course-copy";
import { PriceNote } from "./PriceNote";
import { priceTagUnit } from "./price-list";

type PriceFields = Pick<
  CourseSummary,
  "priceCurrency" | "priceAmountMinor" | "priceUnit"
> &
  Partial<Pick<CourseSummary, "priceNote">>;

/** Why there is no figure: the weeks are missing or wrong, or no total can be given. */
export type NoQuote = "enter_weeks" | "choose_in_range" | "unavailable";

/**
 * The total, on one line, in the one polite live region: a screen reader hears
 * the new figure when the weeks change and not the whole card again. It is its
 * own component so the phone's sheet can pin it above the button, where a
 * visitor tapping a length sees it change.
 */
export function QuoteTotal({
  course,
  quote,
  locale,
  noQuote = "enter_weeks",
  className,
}: {
  course: Pick<PriceFields, "priceUnit" | "priceCurrency">;
  quote: Quote | null;
  locale: Locale;
  noQuote?: NoQuote;
  className?: string;
}) {
  const copy = COURSE_COPY[locale];
  const perWeek = course.priceUnit === "per_week";

  return (
    <p
      aria-live="polite"
      aria-atomic="true"
      dir={direction(locale)}
      lang={locale}
      className={cn(
        "flex items-baseline justify-between gap-4 tabular-nums",
        className,
      )}
    >
      {quote ? (
        <>
          <span className="text-ink text-sm font-medium">
            {quote.indicative
              ? copy.quote.indicative
              : perWeek && quote.weeks !== null
                ? copy.quote.totalFor(quote.weeks)
                : copy.quote.total}
          </span>
          <span className="text-ink text-2xl font-semibold">
            <bdi>{formatMoney(quote.totalMinor, quote.currency, locale)}</bdi>
          </span>
        </>
      ) : (
        <span className="text-ink-muted text-sm">
          {noQuote === "unavailable"
            ? copy.quote.unavailable
            : noQuote === "choose_in_range"
              ? copy.quote.chooseInRange
              : copy.quote.noQuote}
        </span>
      )}
    </p>
  );
}

export interface QuoteSummaryProps {
  course: PriceFields;
  /** The `computeQuote` result for the weeks chosen; null when there is none. */
  quote: Quote | null;
  /**
   * The accommodation the visitor picked, shown in its own block under its own
   * price line. It is paid to the school and is never part of `quote`.
   */
  accommodation: AccommodationSummary | null;
  locale: Locale;
  /** Why there is no quote, when `quote` is null. */
  noQuote?: NoQuote;
  /** Leave the total to the caller (the sheet pins it in its footer). */
  showTotal?: boolean;
  /** False where the page already shows the note beside the card (CourseGlance). */
  showNote?: boolean;
  className?: string;
}

/**
 * What the course costs for the weeks chosen, and what is not in it.
 *
 * Every figure comes from the `Quote` (the same `computeQuote` the server runs
 * when the application is submitted) and is drawn through `formatMoney` in the
 * course's own currency. Nothing is added up or converted here. Accommodation
 * sits BELOW the total in its own block, priced in its own currency and unit,
 * and says it is paid to the school: it is not in the quote the service
 * captures, so it must not look as if it were.
 *
 * Only the money is isolated (`<bdi>`), not the whole "price × weeks" line: an
 * isolate takes its direction from its first strong character, which is the
 * currency, so wrapping the line laid it out left to right and put the count on
 * the wrong side of its noun in Arabic.
 */
export function QuoteSummary({
  course,
  quote,
  accommodation,
  locale,
  noQuote = "enter_weeks",
  showTotal = true,
  showNote = true,
  className,
}: QuoteSummaryProps) {
  const copy = COURSE_COPY[locale];
  const money = (minor: number) =>
    formatMoney(minor, course.priceCurrency, locale);
  const weeksText =
    quote?.weeks != null ? copy.apply.weeksLabel(quote.weeks) : null;
  const perWeek = course.priceUnit === "per_week";

  return (
    <div
      dir={direction(locale)}
      lang={locale}
      className={cn("space-y-4", className)}
    >
      {showNote && <PriceNote note={course.priceNote} locale={locale} />}
      <div>
        {quote && (
          <dl className="text-ink space-y-2 text-sm tabular-nums">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-ink-muted">
                {perWeek && weeksText
                  ? copy.quote.tuition
                  : copy.quote.tuitionWholeCourse}
              </dt>
              <dd className="text-end">
                {perWeek && weeksText ? (
                  <>
                    <span className="text-ink-muted block">
                      <bdi>
                        {money(
                          quote.weeks
                            ? quote.tuitionMinor / quote.weeks
                            : course.priceAmountMinor,
                        )}
                      </bdi>{" "}
                      × {weeksText}
                    </span>
                    <span>
                      <bdi>{money(quote.tuitionMinor)}</bdi>
                    </span>
                  </>
                ) : (
                  <span>
                    <bdi>{money(quote.tuitionMinor)}</bdi>
                  </span>
                )}
              </dd>
            </div>
            {!quote.enrolmentFeePublished && (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink-muted">{copy.quote.enrolmentFee}</dt>
                <dd className="text-end">
                  {copy.quote.enrolmentFeeNotPublished}
                </dd>
              </div>
            )}
            {quote.enrolmentFeePublished && quote.enrolmentFeeMinor > 0 && (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink-muted">{copy.quote.enrolmentFee}</dt>
                <dd className="text-end">
                  <bdi>{money(quote.enrolmentFeeMinor)}</bdi>
                </dd>
              </div>
            )}
          </dl>
        )}

        {showTotal && (
          <QuoteTotal
            course={course}
            quote={quote}
            locale={locale}
            noQuote={noQuote}
            className={quote ? "border-line mt-3 border-t pt-3" : undefined}
          />
        )}
      </div>

      {accommodation && (
        <section
          aria-label={copy.quote.accommodationHeading}
          className="bg-surface-sunken rounded-control p-3 text-sm"
        >
          <h3 className="text-ink font-medium">
            {copy.quote.accommodationHeading}
          </h3>
          <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="text-ink min-w-0">
              <bdi>{accommodation.name}</bdi>
            </span>
            <PriceTag
              amountMinor={accommodation.priceAmountMinor}
              currency={accommodation.priceCurrency}
              locale={locale}
              unit={priceTagUnit(accommodation.priceUnit)}
            />
          </p>
          <p className="text-ink-muted mt-1">{copy.quote.accommodationNote}</p>
        </section>
      )}
    </div>
  );
}
