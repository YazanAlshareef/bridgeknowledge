import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import type { Locale } from "@/lib/locale";

const COPY: Record<
  Locale,
  { from: string; per: Record<"week" | "total", string> }
> = {
  en: { from: "From", per: { week: "/ week", total: "total" } },
  ar: { from: "من", per: { week: "/ أسبوع", total: "إجمالي" } },
};

/**
 * A price, made of what the system actually holds: an integer amount in the
 * currency's minor unit and its ISO 4217 code. The digits and the symbol come
 * from `formatMoney` (Intl, the currency's own exponent, Western digits in
 * Arabic), never from arithmetic here, and the currency is never converted:
 * a price in one currency is shown in that currency or not at all.
 *
 * `from` prefixes "From" for a starting price. `unit` appends "/ week" or
 * "total". `tabular-nums` keeps a column of these aligned; it is not optional
 * on a price (bridge-design 4a).
 *
 * A missing amount or currency renders formatMoney's "Price on request", so a
 * school with no published price does not read as free.
 */
export function PriceTag({
  amountMinor,
  currency,
  locale,
  unit,
  from = false,
  className,
}: {
  amountMinor: number;
  currency: string;
  locale: Locale;
  unit?: "week" | "total";
  from?: boolean;
  className?: string;
}) {
  const copy = COPY[locale];
  return (
    <span className={cn("text-ink tabular-nums", className)}>
      {from && <span className="text-ink-muted text-sm">{copy.from} </span>}
      <span className="font-semibold">
        {formatMoney(amountMinor, currency, locale)}
      </span>
      {unit && (
        <span className="text-ink-muted text-sm"> {copy.per[unit]}</span>
      )}
    </span>
  );
}
