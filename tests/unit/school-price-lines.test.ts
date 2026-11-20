import { describe, expect, it } from "vitest";

import type { PriceBasis } from "@/server/domain/catalogue";
import { lowestPerCurrencyAndUnit } from "@/server/services/school-search.service";

/**
 * Characterization of the pure function behind every school price line (search
 * card, school page header, shortlist). It pins CURRENT behaviour: one entry
 * per currency AND unit, the cheapest course (its ladder minimum when it has a
 * ladder), the winning course's basis and tier range, ordered by currency code
 * then unit. Importing the service module needs no database: the connection
 * is created on the first `db()` call, not at import.
 */

type Row = Parameters<typeof lowestPerCurrencyAndUnit>[0][number];

const row = (
  priceCurrency: string,
  priceUnit: string,
  priceAmountMinor: number,
  extra: { priceBasis?: PriceBasis | null; tiers?: number[] } = {},
): Row => ({
  priceCurrency,
  priceUnit,
  priceAmountMinor,
  priceBasis: extra.priceBasis ?? null,
  ...(extra.tiers
    ? { priceTiers: extra.tiers.map((priceMinor) => ({ priceMinor })) }
    : {}),
});

describe("lowestPerCurrencyAndUnit", () => {
  it("returns an empty list for no courses", () => {
    expect(lowestPerCurrencyAndUnit([])).toEqual([]);
  });

  it("keeps the lowest amount per currency and unit, separately", () => {
    const out = lowestPerCurrencyAndUnit([
      row("GBP", "per_week", 30000),
      row("GBP", "per_week", 25000),
      row("GBP", "per_week", 28000),
      row("GBP", "per_course", 90000),
      row("GBP", "per_course", 120000),
    ]);
    expect(out.map((e) => [e.unit, e.lowestPriceMinor])).toEqual([
      ["per_week", 25000],
      ["per_course", 90000],
    ]);
  });

  it("never merges currencies, even when one amount is numerically lower", () => {
    // 5000 fils is not cheaper than 30000 pence; nothing is compared across currencies.
    const out = lowestPerCurrencyAndUnit([
      row("KWD", "per_week", 5000),
      row("GBP", "per_week", 30000),
    ]);
    expect(out.map((e) => [e.currency, e.lowestPriceMinor])).toEqual([
      ["GBP", 30000],
      ["KWD", 5000],
    ]);
  });

  it("uses a ladder minimum below the list price as the course's cheapest rate", () => {
    const [entry] = lowestPerCurrencyAndUnit([
      row("GBP", "per_week", 30000, { tiers: [26000, 22000, 28000] }),
    ]);
    expect(entry?.lowestPriceMinor).toBe(22000);
  });

  it("lets a ladder beat another course whose list price is lower", () => {
    const [entry] = lowestPerCurrencyAndUnit([
      row("GBP", "per_week", 25000),
      row("GBP", "per_week", 30000, { tiers: [20000, 26000] }),
    ]);
    expect(entry?.lowestPriceMinor).toBe(20000);
  });

  // characterization: current behaviour, see report
  // A list price below every tier is not what the service's comments describe
  // (list price = top of the ladder), so a data fault or a doc mismatch if it occurs.
  it("keeps the list price when it is below every ladder tier", () => {
    const [entry] = lowestPerCurrencyAndUnit([
      row("GBP", "per_week", 18000, { tiers: [20000, 26000] }),
    ]);
    expect(entry?.lowestPriceMinor).toBe(18000);
  });

  // characterization: current behaviour, see report
  // List price 30000 is above the ladder top (27000), yet the range maxMinor is 27000,
  // not the list price the service comment calls "the top".
  it("carries the winning course's basis and tier range, not the losers'", () => {
    const [entry] = lowestPerCurrencyAndUnit([
      row("GBP", "per_week", 25000, { priceBasis: "exact" }),
      row("GBP", "per_week", 30000, {
        priceBasis: "estimate",
        tiers: [20000, 27000],
      }),
      row("GBP", "per_week", 40000, { priceBasis: "from" }),
    ]);
    expect(entry).toEqual({
      currency: "GBP",
      unit: "per_week",
      lowestPriceMinor: 20000,
      basis: "estimate",
      tierRange: { minMinor: 20000, maxMinor: 27000 },
    });
  });

  it("keeps the first course on an exact tie", () => {
    const [entry] = lowestPerCurrencyAndUnit([
      row("GBP", "per_week", 25000, { priceBasis: "exact" }),
      row("GBP", "per_week", 25000, { priceBasis: "from" }),
    ]);
    expect(entry?.basis).toBe("exact");
  });

  it("passes a null basis through", () => {
    const [entry] = lowestPerCurrencyAndUnit([row("GBP", "per_week", 25000)]);
    expect(entry?.basis).toBeNull();
  });

  // characterization: current behaviour, see report
  // List price 100 sits above the one-tier and flat ladders (80), so "list price is the
  // top" would give a 80-100 range; the helper returns null (SchoolPriceEntry.tierRange: "null when no ladder").
  it("has no tier range without a ladder, with one tier, or with a flat ladder", () => {
    const ranges = [
      row("AAA", "per_week", 100),
      row("BBB", "per_week", 100, { tiers: [] }),
      row("CCC", "per_week", 100, { tiers: [80] }),
      row("DDD", "per_week", 100, { tiers: [80, 80] }),
    ];
    expect(lowestPerCurrencyAndUnit(ranges).map((e) => e.tierRange)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it("builds the tier range from the tiers alone, not the list price", () => {
    // characterization: current behaviour, see report
    // List price 30000 is above both tiers, yet the range tops out at 26000.
    const [entry] = lowestPerCurrencyAndUnit([
      row("GBP", "per_week", 30000, { tiers: [22000, 26000] }),
    ]);
    expect(entry?.tierRange).toEqual({ minMinor: 22000, maxMinor: 26000 });
  });

  it("orders by currency code, then by unit in PRICE_UNITS order", () => {
    const out = lowestPerCurrencyAndUnit([
      row("USD", "per_course", 1),
      row("GBP", "per_night", 2),
      row("USD", "per_week", 3),
      row("GBP", "per_week", 4),
      row("GBP", "per_course", 5),
    ]);
    expect(out.map((e) => `${e.currency}/${e.unit}`)).toEqual([
      "GBP/per_week",
      "GBP/per_course",
      "GBP/per_night",
      "USD/per_week",
      "USD/per_course",
    ]);
  });

  it("does not depend on input order for the entries it returns", () => {
    const rows = [
      row("GBP", "per_week", 30000),
      row("AUD", "per_week", 40000),
      row("GBP", "per_week", 25000),
    ];
    expect(lowestPerCurrencyAndUnit([...rows].reverse())).toEqual(
      lowestPerCurrencyAndUnit(rows),
    );
  });

  it("sorts an unrecognised unit before every known unit of its currency", () => {
    // characterization: current behaviour, see report
    // PRICE_UNITS.indexOf is -1 for an unknown string; the input type allows any string.
    const out = lowestPerCurrencyAndUnit([
      row("GBP", "per_week", 100),
      row("GBP", "per_month", 200),
    ]);
    expect(out.map((e) => e.unit)).toEqual(["per_month", "per_week"]);
  });
});
