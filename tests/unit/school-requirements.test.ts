import { describe, expect, it } from "vitest";

import { requirementRows } from "@/components/discovery/requirements";
import type { CourseSummary } from "@/server/services/school-search.types";

const course = (over: Partial<CourseSummary>): CourseSummary => ({
  id: "c",
  slug: "c",
  name: "General English",
  courseType: "general_english",
  description: null,
  lessonsPerWeek: 20,
  minWeeks: 1,
  maxWeeks: null,
  minAge: null,
  maxAge: null,
  minEnglishLevel: null,
  priceAmountMinor: 10000,
  priceCurrency: "EUR",
  priceUnit: "per_week",
  enrolmentFeeMinor: 0,
  ...over,
});

describe("requirementRows", () => {
  it("keeps what the school published and leaves the rest null", () => {
    const rows = requirementRows([
      course({
        name: "IELTS",
        minEnglishLevel: "B1",
        minAge: 16,
        maxAge: null,
      }),
      course({ name: "General" }),
    ]);
    expect(rows).toEqual([
      { name: "IELTS", level: "B1", age: { min: 16, max: null } },
      { name: "General", level: null, age: null },
    ]);
  });

  it("returns no rows when there is no course", () => {
    expect(requirementRows([])).toEqual([]);
  });

  it("treats a course with only a maximum age as having an age rule", () => {
    expect(requirementRows([course({ maxAge: 17 })])[0].age).toEqual({
      min: null,
      max: 17,
    });
  });
});
