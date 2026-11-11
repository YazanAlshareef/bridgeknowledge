import { PriceTag } from "@/components/ui/price-tag";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import type { Locale } from "@/lib/locale";
import type { PriceBasis } from "@/server/domain/catalogue";

// Not imported from discovery/price-list, which renders this component.
const UNIT_OF: Record<string, "week" | "course" | "night" | undefined> = {
  per_week: "week",
  per_course: "course",
  per_night: "night",
};

const COPY = {
  en: {
    from: "From",
    to: "to",
    per: { week: "/ week", course: "per course", night: "per night" },
    estimate: "(estimate)",
    offer: (price: string, date: string) =>
      `Offer ${price} until ${date}, confirm with the school`,
    checked: (date: string) => `Price checked on ${date}`,
  },
  ar: {
    from: "من",
    to: "إلى",
    per: { week: "/ أسبوع", course: "لكل دورة", night: "لكل ليلة" },
    estimate: "(تقديري)",
    offer: (price: string, date: string) =>
      `عرض ${price} حتى ${date}، أكّد مع المدرسة`,
    checked: (date: string) => `تم التحقق من السعر في ${date}`,
  },
} as const;

/** `2026-12-31` as "31 Dec 2026" (UTC, Western digits in both languages). */
function formatDay(day: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/**
 * One price, said honestly: what it is, what it is per, and where it comes
 * from. Exact and legacy prices look exactly as before; a "from" price says
 * "From"; an estimate says so; a ladder reads "From 195 to 295 / week"; a
 * running offer shows its end date; a checked date says when the school's price
 * was last read. Integer minor units and the school's own currency, never
 * converted (D-0005). Money sits in `<bdi>` so Arabic never reorders it.
 *
 * `showFrom={false}` is for a caller whose own caption already says "From"
 * (the search card).
 */
export function PriceLine({
  amountMinor,
  currency,
  unit,
  basis = null,
  tierRange = null,
  promo = null,
  checkedOn = null,
  showFrom = true,
  tone = "default",
  locale,
  className,
}: {
  amountMinor: number | null | undefined;
  currency: string | null | undefined;
  unit: string;
  basis?: PriceBasis | null;
  /** Cheapest and dearest weekly rate of the ladder; absent for no ladder. */
  tierRange?: { minMinor: number; maxMinor: number } | null;
  /** A running offer only; the service drops one whose end date has passed. */
  promo?: { priceMinor: number; endsOn: string } | null;
  checkedOn?: string | null;
  showFrom?: boolean;
  tone?: "default" | "band";
  locale: Locale;
  className?: string;
}) {
  const copy = COPY[locale];
  const tagUnit = UNIT_OF[unit];
  const per = tagUnit ? copy.per[tagUnit] : null;
  const muted = tone === "band" ? "text-band-muted" : "text-ink-muted";
  // "from" and "estimate" qualify the price: the second accent marks them (v2);
  // the words themselves are unchanged. On a band they stay muted.
  const hint =
    tone === "band" ? "text-band-muted" : "text-accent-2-strong font-medium";
  const available =
    amountMinor != null &&
    formatMoney(amountMinor, currency, locale) !==
      formatMoney(null, null, locale);

  const range =
    available && tierRange && tierRange.minMinor < tierRange.maxMinor
      ? tierRange
      : null;

  // Nothing to add to a plain price: render it exactly as before.
  if (!range && !promo && !checkedOn && basis !== "estimate") {
    return (
      <PriceTag
        amountMinor={amountMinor}
        currency={currency}
        locale={locale}
        unit={tagUnit}
        from={showFrom && basis === "from"}
        tone={tone}
        className={className}
      />
    );
  }

  return (
    <span className={cn("block", className)}>
      {range ? (
        <span className="tabular-nums">
          {showFrom && (
            <span className={cn(hint, "text-sm")}>{copy.from} </span>
          )}
          <span className="font-semibold">
            <bdi>{formatMoney(range.minMinor, currency, locale)}</bdi> {copy.to}{" "}
            <bdi>{formatMoney(range.maxMinor, currency, locale)}</bdi>
          </span>
          {per && (
            <>
              {" "}
              <span className={cn(muted, "text-sm whitespace-nowrap")}>
                {per}
              </span>
            </>
          )}
          {basis === "estimate" && (
            <span className={cn(hint, "text-sm")}> {copy.estimate}</span>
          )}
        </span>
      ) : (
        <span>
          <PriceTag
            amountMinor={amountMinor}
            currency={currency}
            locale={locale}
            unit={tagUnit}
            from={showFrom && basis === "from"}
            tone={tone}
          />
          {available && basis === "estimate" && (
            <span className={cn(hint, "text-sm")}> {copy.estimate}</span>
          )}
        </span>
      )}
      {available && promo && (
        <span className={cn(muted, "mt-1 block text-sm tabular-nums")}>
          {copy.offer(
            formatMoney(promo.priceMinor, currency, locale),
            formatDay(promo.endsOn, locale),
          )}
        </span>
      )}
      {available && checkedOn && (
        <span className={cn(muted, "mt-1 block text-sm")}>
          {copy.checked(formatDay(checkedOn, locale))}
        </span>
      )}
    </span>
  );
}

/** The cheapest and dearest weekly rate of a course's ladder, or null with no spread. */
export function courseTierRange(
  tiers: readonly { priceMinor: number }[],
): { minMinor: number; maxMinor: number } | null {
  if (tiers.length < 2) return null;
  const rates = tiers.map((t) => t.priceMinor);
  const minMinor = Math.min(...rates);
  const maxMinor = Math.max(...rates);
  return minMinor < maxMinor ? { minMinor, maxMinor } : null;
}
