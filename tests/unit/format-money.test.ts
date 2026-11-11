import { describe, expect, it } from "vitest";

import {
  formatMoney,
  minorUnitExponent,
  toMajorUnitString,
} from "@/lib/format-money";

/**
 * Money is stored as an integer in the currency's minor unit. The number of
 * minor units per major unit is NOT 100 everywhere — the Gulf three-decimal
 * currencies are 1000 — so these tests assert the magnitude of the rendered
 * number, not just that something came back.
 *
 * Assertions read the digits out of the formatted string rather than matching
 * the whole string, because currency symbol placement, the space before the
 * symbol (U+00A0 in several locales) and the Arabic digit shapes are all CLDR
 * data that legitimately changes between runtime versions. The decimal
 * magnitude is the part that must never change.
 */

/**
 * The formatted amount as a plain decimal string, whatever locale rendered it.
 *
 * Arabic renders digits as Arabic-Indic, uses U+066B/U+066C as the decimal and
 * group separators, wraps the result in bidi marks and puts a detached minus
 * sign in front of them — so the sign is looked for separately from the digits.
 */
function latinDigits(formatted: string): string {
  const normalised = formatted
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\u066b/g, ".")
    .replace(/\u066c/g, ",");
  const negative = /[-\u2212]/.test(normalised);
  const match = normalised.match(/\d[\d,]*(?:\.\d+)?/);
  const digits = match ? match[0].replace(/,/g, "") : "";
  return negative ? `-${digits}` : digits;
}

describe("minorUnitExponent", () => {
  it("reports three decimals for the Gulf dinar currencies", () => {
    // 1 dinar = 1000 fils. Getting these wrong is a ten-fold pricing error.
    expect(minorUnitExponent("KWD")).toBe(3);
    expect(minorUnitExponent("BHD")).toBe(3);
    expect(minorUnitExponent("OMR")).toBe(3);
    expect(minorUnitExponent("JOD")).toBe(3);
    expect(minorUnitExponent("TND")).toBe(3);
  });

  it("reports two decimals for the hundredth-unit currencies", () => {
    for (const code of [
      "SAR",
      "AED",
      "QAR",
      "GBP",
      "EUR",
      "USD",
      "CAD",
      "AUD",
    ]) {
      expect(minorUnitExponent(code)).toBe(2);
    }
  });

  it("reports zero decimals for currencies with no minor unit in use", () => {
    expect(minorUnitExponent("JPY")).toBe(0);
    expect(minorUnitExponent("KRW")).toBe(0);
  });

  it("is case and whitespace insensitive", () => {
    expect(minorUnitExponent(" kwd ")).toBe(3);
  });

  it("falls back to two decimals for a code it cannot resolve", () => {
    expect(minorUnitExponent("ZZZ")).toBe(2);
    expect(minorUnitExponent("not-a-code")).toBe(2);
  });
});

describe("toMajorUnitString", () => {
  it("places the decimal point by the currency's own exponent", () => {
    expect(toMajorUnitString(250_000, "KWD")).toBe("250.000");
    expect(toMajorUnitString(250_000, "SAR")).toBe("2500.00");
    expect(toMajorUnitString(250_000, "JPY")).toBe("250000");
  });

  it("pads amounts smaller than one major unit", () => {
    expect(toMajorUnitString(5, "KWD")).toBe("0.005");
    expect(toMajorUnitString(5, "SAR")).toBe("0.05");
    expect(toMajorUnitString(0, "SAR")).toBe("0.00");
  });

  it("keeps the sign on negative amounts", () => {
    expect(toMajorUnitString(-1_234, "KWD")).toBe("-1.234");
    expect(toMajorUnitString(-1, "SAR")).toBe("-0.01");
  });

  it("is exact for a value float division rounds the wrong way", () => {
    // (8666595189510707 / 100).toFixed(2) is "86665951895107.06" — the last
    // halala is lost in the double. Splitting the digits cannot lose it.
    expect(toMajorUnitString(8_666_595_189_510_707, "SAR")).toBe(
      "86665951895107.07",
    );
  });
});

describe("formatMoney", () => {
  it("formats KWD against its 1000-fils minor unit", () => {
    // 250000 fils is 250 dinar. Under a hardcoded 2-decimal assumption this
    // renders as 2500.00 — ten times the real price.
    expect(latinDigits(formatMoney(250_000, "KWD", "en"))).toBe("250.000");
    expect(latinDigits(formatMoney(1_234, "KWD", "en"))).toBe("1.234");
    expect(formatMoney(250_000, "KWD", "en")).toContain("KWD");
  });

  it("formats SAR against its 100-halala minor unit", () => {
    expect(latinDigits(formatMoney(250_000, "SAR", "en"))).toBe("2500.00");
    expect(latinDigits(formatMoney(24_000, "SAR", "en"))).toBe("240.00");
  });

  it("does not confuse the two: the same integer differs by a factor of ten", () => {
    const kwd = Number(latinDigits(formatMoney(250_000, "KWD", "en")));
    const sar = Number(latinDigits(formatMoney(250_000, "SAR", "en")));
    expect(sar).toBeCloseTo(kwd * 10, 5);
  });

  it("keeps the same magnitude in Arabic as in English", () => {
    expect(latinDigits(formatMoney(250_000, "KWD", "ar"))).toBe("250.000");
    expect(latinDigits(formatMoney(250_000, "SAR", "ar"))).toBe("2500.00");
  });

  it("writes Arabic prices in Western digits, like the rest of the copy", () => {
    // Counts, years and hand-written numbers in the Arabic copy are all
    // Western digits. A price in Arabic-Indic digits (٢٤٠٫٠٠) beside
    // "3 دورات" on the same card mixed two digit systems. See D-0019.
    const price = formatMoney(24_000, "GBP", "ar");
    expect(price).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
    expect(price).toMatch(/240/);
  });

  it("isolates a Latin currency symbol inside Arabic text", () => {
    // Intl gives "240.00 UK£" for Arabic. In a right-to-left line the "£"
    // is a weak character between Latin "UK" and the Arabic paragraph edge,
    // so the bidi algorithm moved it and the card read "£UK 240.00". A
    // first-strong isolate around the symbol keeps "UK£" in one piece.
    expect(formatMoney(24_000, "GBP", "ar")).toContain("\u2068£\u2069");
    // Item 6: the same symbols as English, for every currency the catalogue uses.
    for (const [code, symbol] of [
      ["EUR", "€"],
      ["GBP", "£"],
      ["AUD", "A$"],
      ["NZD", "NZ$"],
      ["CAD", "CA$"],
      ["USD", "$"],
    ] as const) {
      expect(formatMoney(24_000, code, "ar")).toContain(
        `\u2068${symbol}\u2069`,
      );
      expect(formatMoney(24_000, code, "en")).toContain(symbol);
    }
    // An Arabic symbol is isolated too; the isolate resolves it right to left.
    expect(formatMoney(24_000, "SAR", "ar")).toMatch(
      /\u2068ر\.س\.?\u200f?\u2069/,
    );
    // English needs none of this.
    expect(formatMoney(24_000, "GBP", "en")).not.toMatch(/[\u2066-\u2069]/);
  });

  it("renders the currency's full precision so columns align", () => {
    // A round amount still shows its decimals; a column of prices whose
    // decimals come and go does not line up under tabular numerals.
    expect(latinDigits(formatMoney(24_000, "GBP", "en"))).toBe("240.00");
    expect(latinDigits(formatMoney(240_000, "JPY", "en"))).toBe("240000");
  });

  it("shows a price-on-request message rather than a zero when unpriced", () => {
    expect(formatMoney(null, "SAR", "en")).toBe("Price on request");
    expect(formatMoney(24_000, null, "en")).toBe("Price on request");
    expect(formatMoney(undefined, undefined, "en")).toBe("Price on request");
    expect(formatMoney(null, "SAR", "ar")).toBe("السعر عند الطلب");
    expect(formatMoney(Number.NaN, "SAR", "en")).toBe("Price on request");
  });

  it("distinguishes a genuine zero price from a missing one", () => {
    expect(latinDigits(formatMoney(0, "SAR", "en"))).toBe("0.00");
  });

  it("formats negative amounts, which refunds and credits produce", () => {
    expect(latinDigits(formatMoney(-1_234, "KWD", "en"))).toBe("-1.234");
  });

  it("falls back to the bare code for a currency Intl cannot style", () => {
    // Well-formed but unassigned. Better to show the number and the code than
    // to swallow the price.
    const formatted = formatMoney(1_000, "ZZZ", "en");
    expect(formatted).toContain("ZZZ");
    expect(latinDigits(formatted)).toBe("10.00");
  });

  it("rejects a malformed currency code instead of inventing a symbol", () => {
    expect(formatMoney(1_000, "RIYAL", "en")).toBe("Price on request");
    expect(formatMoney(1_000, "", "en")).toBe("Price on request");
  });
});
