import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { DEMO_SCHOOL_SLUGS } from "@/server/domain/catalogue-import";

describe("DEMO_SCHOOL_SLUGS", () => {
  it("is exactly the schools scripts/seed-catalogue.ts creates", () => {
    const seed = readFileSync("scripts/seed-catalogue.ts", "utf8");
    // Only school entries have a `citySlug` after their name.
    const schoolSlugs = [
      ...seed.matchAll(
        /slug: "([^"]+)",\s*\n\s*name: "[^"]+",\s*\n\s*citySlug:/g,
      ),
    ].map((m) => m[1]);
    expect(schoolSlugs).toHaveLength(20);
    expect([...DEMO_SCHOOL_SLUGS].sort()).toEqual([...schoolSlugs].sort());
  });
});
