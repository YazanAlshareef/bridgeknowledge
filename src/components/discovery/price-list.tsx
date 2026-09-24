import { formatMoney } from "@/lib/format-money";
import { type Locale } from "@/lib/locale";
import type { SchoolPriceEntry } from "@/server/services/school-search.types";

/**
 * A school's lowest published price, one line per currency.
 *
 * Almost every school prices in a single currency and this renders as one
 * line, indistinguishable from a plain price. The list exists for the school
 * that does not: a London centre running a riyal-priced summer intake prices
 * in GBP and SAR, and those two amounts cannot be reconciled. There is no
 * exchange rate in this system, so the component shows both rather than
 * picking a winner — 24000 pence and 11111 halalas have no common "cheapest".
 *
 * The entries arrive sorted by currency code from the service, so the order is
 * stable between requests. Nothing here sums, compares or sorts by amount.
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
    <div className="text-ink text-base font-semibold tabular-nums">
      {prices.map((price) => (
        <p key={price.currency}>
          {formatMoney(price.lowestPriceMinor, price.currency, locale)}
        </p>
      ))}
    </div>
  );
}
