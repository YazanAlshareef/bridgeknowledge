import { describe, expect, it } from "vitest";

import {
  PRICE_LIMITS,
  assessPriceChange,
  canTransitionPriceProposal,
  describePriceRefusal,
  isOpenPriceProposal,
  parseMajorToMinor,
  type PriceProposalStatus,
} from "@/server/domain/pricing";

describe("assessPriceChange", () => {
  it("accepts a whole-number change and reports its size in basis points", () => {
    expect(
      assessPriceChange({ currentMinor: 10_000, proposedMinor: 10_500 }),
    ).toEqual({
      ok: true,
      deltaMinor: 500,
      basisPoints: 500,
      large: false,
    });
    expect(
      assessPriceChange({ currentMinor: 10_000, proposedMinor: 9_000 }),
    ).toEqual({
      ok: true,
      deltaMinor: -1000,
      basisPoints: -1000,
      large: false,
    });
  });

  it("calls a change of more than 25% large, in either direction", () => {
    const up = assessPriceChange({
      currentMinor: 10_000,
      proposedMinor: 12_501,
    });
    expect(up).toMatchObject({ ok: true, large: true });
    const exactly = assessPriceChange({
      currentMinor: 10_000,
      proposedMinor: 12_500,
    });
    expect(exactly).toMatchObject({ ok: true, large: false });
    const down = assessPriceChange({
      currentMinor: 10_000,
      proposedMinor: 7_000,
    });
    expect(down).toMatchObject({ ok: true, large: true });
  });

  it("refuses zero, negative, unchanged, fractional and absurd prices", () => {
    const refusal = (proposedMinor: number) => {
      const v = assessPriceChange({ currentMinor: 10_000, proposedMinor });
      return v.ok ? "ok" : v.reason;
    };
    expect(refusal(0)).toBe("not_positive");
    expect(refusal(-1)).toBe("not_positive");
    expect(refusal(10_000)).toBe("unchanged");
    expect(refusal(10_000.5)).toBe("not_integer");
    expect(refusal(Number.NaN)).toBe("not_integer");
    expect(refusal(Number.POSITIVE_INFINITY)).toBe("not_integer");
    expect(refusal(PRICE_LIMITS.maxMinor + 1)).toBe("too_large");
    expect(refusal(PRICE_LIMITS.maxMinor)).toBe("ok");
  });

  it("lets a missing (zero) price be repaired, and always calls that large", () => {
    expect(
      assessPriceChange({ currentMinor: 0, proposedMinor: 9_900 }),
    ).toEqual({
      ok: true,
      deltaMinor: 9_900,
      basisPoints: 0,
      large: true,
    });
  });

  it("has a sentence for every refusal", () => {
    for (const reason of [
      "not_integer",
      "not_positive",
      "too_large",
      "unchanged",
      "no_current",
    ] as const) {
      expect(describePriceRefusal(reason).length).toBeGreaterThan(10);
    }
  });
});

describe("parseMajorToMinor", () => {
  it("reads two-decimal currencies exactly", () => {
    expect(parseMajorToMinor("1250", "EUR")).toBe(125_000);
    expect(parseMajorToMinor("1250.5", "SAR")).toBe(125_050);
    expect(parseMajorToMinor("1,250.50", "USD")).toBe(125_050);
    expect(parseMajorToMinor(" 0.05 ", "GBP")).toBe(5);
  });

  it("uses each currency's own exponent", () => {
    // JPY has no minor unit; KWD has three.
    expect(parseMajorToMinor("5000", "JPY")).toBe(5_000);
    expect(parseMajorToMinor("5000.5", "JPY")).toBeNull();
    expect(parseMajorToMinor("12.345", "KWD")).toBe(12_345);
    expect(parseMajorToMinor("12.3456", "KWD")).toBeNull();
  });

  it("never rounds or guesses", () => {
    expect(parseMajorToMinor("12.505", "EUR")).toBeNull();
    expect(parseMajorToMinor("0.1", "EUR")).toBe(10);
    expect(parseMajorToMinor("19.99", "EUR")).toBe(1_999);
  });

  it("refuses a decimal comma instead of reading it as thousands", () => {
    for (const bad of ["1250,50", "12,5", "1,25", "1,2500", ",500", "1,,000"]) {
      expect(parseMajorToMinor(bad, "EUR"), bad).toBeNull();
    }
    expect(parseMajorToMinor("1,250", "EUR")).toBe(125_000);
    expect(parseMajorToMinor("12,345,678.9", "EUR")).toBe(1_234_567_890);
  });

  it("refuses anything that is not a plain amount", () => {
    for (const bad of [
      "",
      "abc",
      "-5",
      "1e3",
      "1.2.3",
      "12,5€",
      "NaN",
      "0x10",
      "٣٣",
    ]) {
      expect(parseMajorToMinor(bad, "EUR")).toBeNull();
    }
  });

  it("refuses numbers too large to be exact", () => {
    expect(parseMajorToMinor("9".repeat(30), "EUR")).toBeNull();
  });
});

describe("proposal states", () => {
  const all: PriceProposalStatus[] = [
    "proposed",
    "approved",
    "rejected",
    "applied",
    "withdrawn",
    "stale",
  ];

  it("only allows the intended moves", () => {
    const allowed = new Set([
      "proposed>approved",
      "proposed>rejected",
      "proposed>withdrawn",
      "approved>applied",
      "approved>withdrawn",
      "approved>stale",
    ]);
    for (const from of all) {
      for (const to of all) {
        expect(canTransitionPriceProposal(from, to)).toBe(
          allowed.has(`${from}>${to}`),
        );
      }
    }
  });

  it("cannot reach applied without being approved first", () => {
    expect(canTransitionPriceProposal("proposed", "applied")).toBe(false);
    expect(canTransitionPriceProposal("rejected", "applied")).toBe(false);
  });

  it("holds the course open only while proposed or approved", () => {
    expect(all.filter(isOpenPriceProposal)).toEqual(["proposed", "approved"]);
  });
});
