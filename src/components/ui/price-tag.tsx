import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import type { Locale } from "@/lib/locale";

export type PriceTagUnit = "week" | "course" | "night" | "total";

const COPY: Record<
  Locale,
  { from: string; per: Record<PriceTagUnit, string> }
> = {
  en: {
    from: "From",
    per: {
      week: "/ week",
      course: "per course",
      night: "per night",
      total: "total",
    },
  },
  ar: {
    from: "من",
    per: {
      week: "/ أسبوع",
      course: "/ دورة",
      night: "/ ليلة",
      total: "إجمالي",
    },
  },
};

/**
 * A price, made of what the system actually holds: an integer amount in the
 * currency's minor unit and its ISO 4217 code. The digits and the symbol come
 * from `formatMoney` (Intl, the currency's own exponent, Western digits in
 * Arabic), never from arithmetic here, and the currency is never converted:
 * a price in one currency is shown in that currency or not at all.
 *
 * `from` prefixes "From" for a starting price. `unit` appends "/ week",
 * "per course", "per night" or "total" (say which; never assume a week). `tabular-nums` keeps a column of these aligned; it is not optional
 * on a price (bridge-design 4a).
 *
 * A missing amount or currency (`null`, `undefined`, NaN, or a code that is
 * not ISO 4217) renders formatMoney's "Price on request" ALONE, so a school
 * with no published price does not read as free, and does not read as
 * "From Price on request / week" either: the prefix and the unit belong to a
 * real amount. The props take `null` because that is what an optional column
 * gives you.
 */
export function PriceTag({
  amountMinor,
  currency,
  locale,
  unit,
  from = false,
  tone = "default",
  className,
}: {
  amountMinor: number | null | undefined;
  currency: string | null | undefined;
  locale: Locale;
  unit?: PriceTagUnit;
  from?: boolean;
  /** `band` is for a price on an ink band. */
  tone?: "default" | "band";
  className?: string;
}) {
  const copy = COPY[locale];
  const text = formatMoney(amountMinor, currency, locale);
  // formatMoney's unavailable text is the same for every reason it has no
  // price, so comparing with a fully missing price is the whole test.
  const available = text !== formatMoney(null, null, locale);
  const band = tone === "band";
  const main = band ? "text-band-ink" : "text-ink";
  const muted = band ? "text-band-muted" : "text-ink-muted";

  if (!available) {
    return <span className={cn(muted, "tabular-nums", className)}>{text}</span>;
  }

  return (
    <span className={cn(main, "tabular-nums", className)}>
      {from && <span className={cn(muted, "text-sm")}>{copy.from} </span>}
      <span className="font-semibold">{text}</span>
      {unit && (
        // One unit: "/ week" never splits across two lines.
        // The space BEFORE the unit stays outside the no-wrap span (a space
        // inside it was left behind on the previous line, giving the span two
        // line boxes), and nowrap keeps "/ week" whole (Q11).
        <>
          {" "}
          <span className={cn(muted, "text-sm whitespace-nowrap")}>
            {copy.per[unit]}
          </span>
        </>
      )}
    </span>
  );
}
