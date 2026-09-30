import { describe, expect, it } from "vitest";

import { normaliseDigits, parseWholeNumber } from "@/lib/numerals";

/**
 * An Arabic keyboard can produce Arabic-Indic digits (٠-٩) or the Persian
 * forms (۰-۹). The range fields accept them, so whatever reads a submitted
 * value must turn them into the number the person meant.
 */
describe("numerals", () => {
  it("turns Arabic-Indic and Persian digits into Western digits", () => {
    expect(normaliseDigits("١٢٠")).toBe("120");
    expect(normaliseDigits("۱۲۰")).toBe("120");
    expect(normaliseDigits("£١٥")).toBe("£15");
    expect(normaliseDigits("120")).toBe("120");
  });

  it("parses a whole number in any digit set", () => {
    expect(parseWholeNumber("١٢٠")).toBe(120);
    expect(parseWholeNumber("۱۲۰")).toBe(120);
    expect(parseWholeNumber(" 45 ")).toBe(45);
    expect(parseWholeNumber("0")).toBe(0);
  });

  it("returns null for empty or non-whole input, never NaN or 0", () => {
    expect(parseWholeNumber("")).toBeNull();
    expect(parseWholeNumber("   ")).toBeNull();
    expect(parseWholeNumber("12a")).toBeNull();
    expect(parseWholeNumber("1.5")).toBeNull();
    expect(parseWholeNumber("-3")).toBeNull();
    expect(parseWholeNumber(null)).toBeNull();
    expect(parseWholeNumber(undefined)).toBeNull();
  });
});
