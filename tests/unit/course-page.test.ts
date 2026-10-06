import { describe, expect, it } from "vitest";

import {
  courseApplyReturnPath,
  courseHref,
  parseCourseApplyChoice,
  parseWeeksInput,
  quoteForInput,
  weeksMatch,
  weeksPresets,
} from "@/components/discovery/course-page";
import type { CourseSummary } from "@/server/services/school-search.types";

const course = {
  id: "c1",
  slug: "general-20",
  minWeeks: 2,
  maxWeeks: 24,
  priceAmountMinor: 24000,
  priceCurrency: "GBP",
  priceUnit: "per_week",
  enrolmentFeeMinor: 6000,
} as CourseSummary;

describe("courseHref", () => {
  it("is the course's own page under its school", () => {
    expect(courseHref("a-school", "general-20")).toBe(
      "/schools/a-school/courses/general-20",
    );
  });
});

describe("parseWeeksInput", () => {
  it("reads whole weeks, in Western or Arabic-Indic digits", () => {
    expect(parseWeeksInput("6")).toBe(6);
    expect(parseWeeksInput(" 12 ")).toBe(12);
    expect(parseWeeksInput("٨")).toBe(8);
  });

  it("is null for anything that is not a whole number of weeks", () => {
    for (const text of ["", " ", "abc", "2.5", "-3", "1e2", "0x10", "٣.٥"]) {
      expect(parseWeeksInput(text)).toBeNull();
    }
  });

  it("is null past three digits (no course is that long)", () => {
    expect(parseWeeksInput("1000")).toBeNull();
  });
});

describe("quoteForInput", () => {
  it("is the computeQuote total for valid weeks", () => {
    expect(quoteForInput(course, "4")).toMatchObject({
      ok: true,
      quote: { totalMinor: 24000 * 4 + 6000, weeks: 4 },
    });
  });

  it("explains weeks outside the course's limits instead of quoting", () => {
    expect(quoteForInput(course, "1")).toMatchObject({
      ok: false,
      reason: "out_of_range",
    });
    expect(quoteForInput(course, "25")).toMatchObject({
      ok: false,
      reason: "out_of_range",
    });
    expect(quoteForInput(course, "")).toMatchObject({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("weeksPresets", () => {
  it("offers common lengths inside the course's limits", () => {
    expect(weeksPresets(course)).toEqual([2, 4, 8, 12, 24]);
  });

  it("always includes the minimum, and the maximum when it is short", () => {
    expect(weeksPresets({ minWeeks: 3, maxWeeks: 3 })).toEqual([3]);
    expect(weeksPresets({ minWeeks: 2, maxWeeks: 4 })).toEqual([2, 4]);
    expect(weeksPresets({ minWeeks: 1, maxWeeks: 12 })).toEqual([
      1, 2, 4, 8, 12,
    ]);
  });

  it("stays small for an open-ended course", () => {
    expect(weeksPresets({ minWeeks: 4, maxWeeks: null })).toEqual([
      4, 8, 12, 24,
    ]);
  });
});

describe("parseCourseApplyChoice", () => {
  const accommodations = [{ id: "a1" }, { id: "a2" }];

  it("carries weeks and accommodation back from sign in", () => {
    expect(
      parseCourseApplyChoice(
        { weeks: "6", accommodation: "a2", apply: "1" },
        { course, accommodations },
      ),
    ).toEqual({ weeks: "6", accommodationId: "a2", open: true });
  });

  it("drops weeks outside the course and accommodation from elsewhere", () => {
    expect(
      parseCourseApplyChoice(
        { weeks: "99", accommodation: "other-school" },
        { course, accommodations },
      ),
    ).toEqual({ weeks: "", accommodationId: "", open: false });
  });

  it("ignores junk and repeated parameters", () => {
    expect(
      parseCourseApplyChoice(
        { weeks: ["4", "5"], accommodation: ["a1"], apply: "yes" },
        { course, accommodations },
      ),
    ).toEqual({ weeks: "4", accommodationId: "a1", open: false });
    expect(
      parseCourseApplyChoice({ weeks: "4.5" }, { course, accommodations }),
    ).toMatchObject({ weeks: "" });
  });
});

describe("courseApplyReturnPath", () => {
  it("is this course's page with the choice and apply=1", () => {
    expect(
      courseApplyReturnPath("a-school", "general-20", {
        weeks: "6",
        accommodationId: "a1",
      }),
    ).toBe(
      "/schools/a-school/courses/general-20?weeks=6&accommodation=a1&apply=1",
    );
  });

  it("leaves out what was not chosen, and valid weeks only", () => {
    expect(
      courseApplyReturnPath("a-school", "general-20", {
        weeks: "",
        accommodationId: "",
      }),
    ).toBe("/schools/a-school/courses/general-20?apply=1");
  });
});

describe("weeks typed in Arabic digits", () => {
  it("carries ٨ through sign in as 8", () => {
    expect(
      courseApplyReturnPath("a-school", "general-20", {
        weeks: "٨",
        accommodationId: "",
      }),
    ).toBe("/schools/a-school/courses/general-20?weeks=8&apply=1");
    expect(
      courseApplyReturnPath("a-school", "general-20", {
        weeks: " ١٢ ",
        accommodationId: "",
      }),
    ).toContain("weeks=12");
  });

  it("still leaves out weeks that are not a whole number", () => {
    for (const weeks of ["٣.٥", "x", ""]) {
      expect(
        courseApplyReturnPath("a-school", "general-20", {
          weeks,
          accommodationId: "",
        }),
      ).toBe("/schools/a-school/courses/general-20?apply=1");
    }
  });

  it("selects the matching preset whatever digits were typed", () => {
    expect(weeksMatch("٤", 4)).toBe(true);
    expect(weeksMatch(" 4 ", 4)).toBe(true);
    expect(weeksMatch("۴", 4)).toBe(true);
    expect(weeksMatch("4.0", 4)).toBe(false);
    expect(weeksMatch("", 4)).toBe(false);
    expect(weeksMatch("24", 4)).toBe(false);
  });
});
