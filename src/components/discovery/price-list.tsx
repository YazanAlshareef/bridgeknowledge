import { PriceLine } from "@/components/school/PriceLine";
import { type PriceTagUnit } from "@/components/ui/price-tag";
import { formatMoney } from "@/lib/format-money";
import { type Locale } from "@/lib/locale";
import type { PriceUnit } from "@/server/domain/enums";
import type { SchoolPriceEntry } from "@/server/services/school-search.types";

/**
 * An entry's unit as the PriceTag says it: "/ week", "per course", "per night".
 * A course or accommodation row types its unit loosely (`string`); a value
 * outside the enum gets no unit rather than a wrong one.
 */
export function priceTagUnit(
  unit: PriceUnit | string,
): PriceTagUnit | undefined {
  switch (unit) {
    case "per_week":
      return "week";
    case "per_course":
      return "course";
    case "per_night":
      return "night";
    default:
      return undefined;
  }
}

/**
 * A school's lowest published price, one line per currency AND unit, each
 * saying what it is per.
 *
 * Almost every school prices in a single currency and unit and this renders as
 * one line. The list exists for the school that does not: a London centre
 * running a riyal-priced summer intake prices in GBP and SAR, and a school
 * with a weekly price and a whole-course package has two figures that are not
 * on one scale. There is no exchange rate in this system, so each is shown
 * rather than picking a winner: 24000 pence and 11111 halalas have no common
 * "cheapest", and neither do a weekly price and a package.
 *
 * The entries arrive sorted (currency, then unit) from the service, so the
 * order is stable between requests. Nothing here sums, compares or sorts by
 * amount.
 */
export function PriceList({
  prices,
  locale = "en",
}: {
  prices: readonly SchoolPriceEntry[];
  locale?: Locale;
}) {
  // Search never returns a school without a published course, so this is a
  // defensive branch rather than an expected state. formatMoney owns the
  // "price unavailable" wording in both languages.
  if (prices.length === 0) {
    return (
      <p className="text-ink text-base font-semibold tabular-nums">
        {formatMoney(null, null, locale)}
      </p>
    );
  }

  return (
    <div className="text-base tabular-nums">
      {prices.map((price) => (
        <p key={`${price.currency}-${price.unit}`}>
          <PriceLine
            amountMinor={price.lowestPriceMinor}
            currency={price.currency}
            unit={price.unit}
            basis={price.basis}
            tierRange={price.tierRange}
            locale={locale}
          />
        </p>
      ))}
    </div>
  );
}
