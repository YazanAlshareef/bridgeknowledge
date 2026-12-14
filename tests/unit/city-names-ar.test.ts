import { describe, expect, it } from "vitest";

import {
  CITY_NAME_AR_FALLBACK,
  cityNameAr,
} from "@/server/domain/city-names-ar";

describe("cityNameAr", () => {
  it("keeps a stored Arabic name over the fallback", () => {
    expect(cityNameAr("perth", "بيرث (مخزن)")).toBe("بيرث (مخزن)");
  });

  it("fills a missing or blank stored name from the fallback", () => {
    expect(cityNameAr("perth", null)).toBe("بيرث");
    expect(cityNameAr("perth", undefined)).toBe("بيرث");
    expect(cityNameAr("perth", "   ")).toBe("بيرث");
  });

  it("returns null for a city it knows nothing about", () => {
    expect(cityNameAr("atlantis", null)).toBeNull();
  });

  it("only holds Arabic letters and spaces, with no Latin text", () => {
    for (const [slug, name] of Object.entries(CITY_NAME_AR_FALLBACK)) {
      expect(name, slug).toMatch(/^[؀-ۿ ]+$/u);
    }
  });

  it("covers the 18 live cities that have no stored Arabic name", () => {
    expect(Object.keys(CITY_NAME_AR_FALLBACK)).toHaveLength(18);
  });
});
