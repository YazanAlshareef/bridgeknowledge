/**
 * Money formatting.
 *
 * Money is an integer in the currency's minor unit plus an ISO 4217 code — see
 * docs/DECISIONS.md D-0005. Never a float, at rest or in transit.
 *
 * ## The bug this file exists to avoid
 *
 * "Minor unit" is not always 1/100. ISO 4217 assigns each currency an exponent,
 * and the Gulf is full of three-decimal currencies:
 *
 *   KWD, BHD, OMR, JOD, TND, LYD, IQD — 1000 minor units to the major unit
 *   SAR, AED, QAR, GBP, USD, EUR      — 100
 *   JPY, KRW, ISK, VND                — 1
 *
 * A helper that assumes 100 everywhere prints a 250.000 KWD course as
 * "KWD 2,500.00" — an order of magnitude wrong, in the currency of one of the
 * product's core markets. A helper that hardcodes a lookup table is only as
 * correct as the day someone last edited the table; the version this replaced
 * had KWD, BHD and OMR right but silently fell back to 100 for JOD and TND,
 * which is the same ten-fold error with a smaller blast radius.
 *
 * So the exponent is not written down here at all. `Intl.NumberFormat` already
 * carries CLDR's currency digit data, and reports it through
 * `resolvedOptions()`. That table ships with the runtime and is maintained by
 * people who do this full time.
 *
 * Known divergence: CLDR reports 0 digits for MGA and MRU where ISO 4217 says
 * 2. Neither is a study-destination currency; if one ever is, decide
 * deliberately rather than discovering it in production.
 *
 * ## Why the conversion is done on strings
 *
 * `amountMinor / 100` is floating-point division, and floating point cannot
 * represent most decimal fractions. Splitting the integer's digits and
 * inserting a decimal point is exact for every value, then `format()` is given
 * that string — ECMA-402 reads a string argument as an exact decimal rather
 * than rounding it through a double first.
 *
 * The input is still a JavaScript number, so amounts above
 * `Number.MAX_SAFE_INTEGER` minor units are already imprecise before this code
 * sees them. That ceiling is 90 trillion SAR; if the product ever handles
 * amounts near it, the amount type has to change first, not the formatter.
 */
import { intlLocale, type Locale } from "@/lib/locale";

/** Shown instead of a price when there is no amount or no currency to show. */
const PRICE_UNAVAILABLE: Record<Locale, string> = {
  en: "Price on request",
  ar: "السعر عند الطلب",
};

/**
 * Exponents are resolved once per currency. `Intl.NumberFormat` construction is
 * not cheap and a comparison table formats a price on every row.
 */
const exponentCache = new Map<string, number>();

/** Currencies whose Arabic CLDR symbol ("UK£", "AU$") differs from the English one. */
function englishSymbol(code: string, arabicSymbol: string): string {
  if (/[\u0600-\u06FF]/.test(arabicSymbol)) return arabicSymbol;
  return (
    new Intl.NumberFormat("en-US", { style: "currency", currency: code })
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value ?? arabicSymbol
  );
}

/** ISO 4217 codes are exactly three letters. Anything else is not a currency. */
function normaliseCurrency(code: string): string | null {
  const upper = code.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : null;
}

/**
 * How many minor units make one major unit, as a power of ten, for `currency`.
 *
 * Read from the runtime's CLDR data rather than a table maintained here.
 * Falls back to 2 for a well-formed code the runtime does not recognise, which
 * is the same thing `Intl` itself does for an unknown code.
 */
export function minorUnitExponent(currency: string): number {
  const code = normaliseCurrency(currency);
  if (code === null) return 2;

  const cached = exponentCache.get(code);
  if (cached !== undefined) return cached;

  let exponent = 2;
  try {
    exponent =
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: code,
      }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    // RangeError for a code Intl rejects outright. 2 is the safe default.
  }

  exponentCache.set(code, exponent);
  return exponent;
}

/**
 * Exact decimal string for `amountMinor` in `currency`, without ever putting
 * the value through a float. `-12345` at exponent 3 becomes `"-12.345"`.
 */
export function toMajorUnitString(
  amountMinor: number,
  currency: string,
): string {
  const exponent = minorUnitExponent(currency);
  // Money arrives as an integer. Rounding a non-integer rather than truncating
  // keeps a half-unit rounding error from becoming a whole-unit one.
  const whole = Math.round(amountMinor);
  const sign = whole < 0 ? "-" : "";
  const digits = Math.abs(whole).toString();

  if (exponent === 0) return `${sign}${digits}`;

  const padded = digits.padStart(exponent + 1, "0");
  const major = padded.slice(0, padded.length - exponent);
  const minor = padded.slice(padded.length - exponent);
  return `${sign}${major}.${minor}`;
}

/**
 * Format an integer minor-unit amount for display.
 *
 * Always renders the currency's full precision — `SAR 240.00`, not `SAR 240` —
 * because prices sit in tabular columns beside one another and a column whose
 * decimals come and go does not align.
 *
 * `options.trimWholeAmounts` is for places that name a threshold rather than
 * list a price (an applied-filter chip): "£240" instead of "£240.00".
 *
 * Returns a localised "price on request" rather than a zero or an empty string
 * when either the amount or the currency is missing: a school with no published
 * price has no price, and rendering that as "0" would be a lie about the cost.
 */
export function formatMoney(
  amountMinor: number | null | undefined,
  currencyCode: string | null | undefined,
  locale: Locale = "en",
  options: { trimWholeAmounts?: boolean } = {},
): string {
  if (
    amountMinor === null ||
    amountMinor === undefined ||
    !Number.isFinite(amountMinor) ||
    !currencyCode
  ) {
    return PRICE_UNAVAILABLE[locale];
  }

  const code = normaliseCurrency(currencyCode);
  if (code === null) return PRICE_UNAVAILABLE[locale];

  const major = toMajorUnitString(amountMinor, code);
  const tag = intlLocale(locale);

  try {
    // The cast is a type-level formality, not a runtime risk:
    // `toMajorUnitString` only ever returns digits with an optional leading
    // `-` and one `.`, which is exactly what `StringNumericLiteral` describes.
    // `trimWholeAmounts` drops ".00" from a whole amount only ("£240", for a
    // filter chip), never an amount with minor units ("£240.50" stays), so it
    // cannot change what a number means. Prices in a list keep full precision.
    const whole = options.trimWholeAmounts && /^-?\d+(\.0+)?$/.test(major);
    const parts = new Intl.NumberFormat(tag, {
      style: "currency",
      currency: code,
      ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
    }).formatToParts(major as `${number}`);

    if (locale !== "ar") return parts.map((part) => part.value).join("");

    // Arabic CLDR output is "240.00 UK£"; the English symbol ("£") is what the
    // site shows everywhere else, so a Latin-symbol currency keeps it
    // (real-data QA item 6). Arabic-script symbols (ر.س.) are left alone.
    // weak character stranded between Latin "UK" and the Arabic paragraph
    // edge, so the bidi algorithm moves it and the screen reads "£UK 240.00".
    // A first-strong isolate (U+2068 … U+2069) around the symbol lays it out
    // in its own direction: "UK£" stays whole, "ر.س." stays right to left.
    return parts
      .map((part) =>
        part.type === "currency"
          ? `⁨${englishSymbol(code, part.value)}⁩`
          : part.value,
      )
      .join("");
  } catch {
    // A well-formed code the runtime cannot style. Show the number and the code
    // rather than nothing — an unfamiliar code is still information.
    return locale === "ar" ? `${major} ${code}` : `${code} ${major}`;
  }
}
