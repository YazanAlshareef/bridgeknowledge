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
import { priceTagUnit } from "./price-list";

export interface QuoteSummaryProps {
  course: Pick<
    CourseSummary,
    "priceCurrency" | "priceAmountMinor" | "priceUnit"
  >;
  /** The `computeQuote` result for the weeks chosen; null when there is none. */
  quote: Quote | null;
  /**
   * The accommodation the visitor picked, shown in its own block under its own
   * price line. It is paid to the school and is never part of `quote`.
   */
  accommodation: AccommodationSummary | null;
  locale: Locale;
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
 * Only the total sits in the polite live region, so a screen reader hears the
 * new figure when the weeks change and not the whole card again.
 */
export function QuoteSummary({
  course,
  quote,
  accommodation,
  locale,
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
                        {copy.quote.tuitionDetail(
                          money(course.priceAmountMinor),
                          weeksText,
                        )}
                      </bdi>
                    </span>
                    <span>{money(quote.tuitionMinor)}</span>
                  </>
                ) : (
                  <span>{money(quote.tuitionMinor)}</span>
                )}
              </dd>
            </div>
            {quote.enrolmentFeeMinor > 0 && (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-ink-muted">{copy.quote.enrolmentFee}</dt>
                <dd className="text-end">{money(quote.enrolmentFeeMinor)}</dd>
              </div>
            )}
          </dl>
        )}

        <p
          aria-live="polite"
          aria-atomic="true"
          className={cn(
            "flex items-baseline justify-between gap-4 tabular-nums",
            quote && "border-line mt-3 border-t pt-3",
          )}
        >
          {quote ? (
            <>
              <span className="text-ink text-sm font-medium">
                {perWeek && weeksText
                  ? copy.quote.totalFor(weeksText)
                  : copy.quote.total}
              </span>
              <span className="text-ink text-2xl font-semibold">
                {money(quote.totalMinor)}
              </span>
            </>
          ) : (
            <span className="text-ink-muted text-sm">{copy.quote.noQuote}</span>
          )}
        </p>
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
