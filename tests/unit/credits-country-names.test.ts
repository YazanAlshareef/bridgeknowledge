import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { COUNTRIES } from "../../scripts/seed-catalogue";
import {
  COUNTRY_NAMES,
  countryLabel,
} from "@/components/photo-credits/CreditsView";
import { COUNTRY_PHOTOS } from "@/lib/country-photos";

const merged = JSON.parse(
  readFileSync(
    join(process.cwd(), "data/catalogue/schools.merged.json"),
    "utf8",
  ),
) as { countries: { code: string }[] };

describe("photo-credits country names", () => {
  const codes = new Set<string>([
    ...COUNTRIES.map((c) => c.code),
    ...merged.countries.map((c) => c.code),
    ...Object.keys(COUNTRY_PHOTOS),
  ]);

  it("covers every country in the seed, the merged catalogue and the photo list", () => {
    expect(codes.size).toBeGreaterThan(0);
    const missing = [...codes].filter((code) => !COUNTRY_NAMES[code]);
    expect(missing).toEqual([]);
  });

  it("falls back to the upper-case ISO code for an unknown country", () => {
    expect(countryLabel("gb")).toBe("United Kingdom");
    expect(countryLabel("zz")).toBe("ZZ");
  });
});
