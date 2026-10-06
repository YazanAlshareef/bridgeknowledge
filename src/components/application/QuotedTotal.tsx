import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import type { Locale } from "@/lib/locale";

import { APPLICATION_COPY } from "./application-copy";

/**
 * The figure a family was quoted when they applied, as stored on the
 * application (`quoted_total_minor` and `quoted_currency`). Every component
 * here is given those two stored values and draws them; none of them looks at
 * the catalogue, so a school changing its price later cannot change what a
 * family reads. Integer minor units through `formatMoney`, in the quote's own
 * currency, never converted.
 */
export interface Quoted {
  amountMinor: number;
  currency: string | null;
  /** The weeks the quote covered; null when the quote was not per week. */
  weeks: number | null;
}

/**
 * The quote on one line, for a card: "Quoted total for 4 weeks  £960.00".
 * The label names the unit the figure covers whenever the application kept
 * its weeks, so a total is never mistaken for a weekly price.
 */
export function QuotedTotalLine({
  quoted,
  locale,
  draft = false,
  className,
}: {
  quoted: Quoted;
  locale: Locale;
  /** A draft says "Total when you started", not that a quote was given. */
  draft?: boolean;
  className?: string;
}) {
  const copy = APPLICATION_COPY[locale];
  return (
    <p
      className={cn(
        "flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 tabular-nums",
        className,
      )}
    >
      <span className="text-ink-muted text-sm">
        {draft
          ? copy.quotedDraft
          : quoted.weeks !== null
            ? copy.quotedTotalFor(quoted.weeks)
            : copy.quotedTotal}
      </span>
      <span className="text-ink font-semibold">
        <bdi>{formatMoney(quoted.amountMinor, quoted.currency, locale)}</bdi>
      </span>
    </p>
  );
}

/**
 * The quote on the application page: the audience's own label ("Quoted
 * total", or what the applicant was quoted), the figure large, then what it
 * covers and its currency code. The code is there because symbols are
 * ambiguous ("$", and a riyal sign many readers cannot name) and the quote is
 * never converted, so the code says exactly what the figure is in.
 */
export function QuoteBlock({
  quoted,
  label,
  locale,
  className,
}: {
  quoted: Quoted;
  label: string;
  locale: Locale;
  className?: string;
}) {
  const copy = APPLICATION_COPY[locale];
  const code = quoted.currency?.trim().toUpperCase() ?? null;
  return (
    <div
      className={cn(
        "border-line bg-surface rounded-card border p-5 sm:shrink-0 lg:min-w-64",
        className,
      )}
    >
      <p className="text-ink-muted text-sm">{label}</p>
      <p className="text-ink mt-1 text-2xl font-semibold tabular-nums">
        <bdi>{formatMoney(quoted.amountMinor, quoted.currency, locale)}</bdi>
      </p>
      {(quoted.weeks !== null || code) && (
        <p className="text-ink-muted mt-1 flex flex-wrap gap-x-2 text-sm tabular-nums">
          {quoted.weeks !== null && (
            <span>{copy.coversWeeks(quoted.weeks)}</span>
          )}
          {code && (
            <span>
              <bdi>{code}</bdi>
            </span>
          )}
        </p>
      )}
    </div>
  );
}
