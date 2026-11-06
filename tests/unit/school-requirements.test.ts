import { describe, expect, it, vi } from "vitest";

import {
  intakeRows,
  requirementRows,
} from "@/components/discovery/requirements";
import { course } from "./school-page-fixtures";

describe("requirementRows", () => {
  it("keeps what the school published and leaves the rest null", () => {
    const rows = requirementRows([
      course({
        name: "IELTS",
        minEnglishLevel: "B1",
        minAge: 16,
        maxAge: null,
      }),
      course({ name: "General", minAge: null }),
    ]);
    expect(rows).toEqual([
      {
        name: "IELTS",
        level: "B1",
        age: { min: 16, max: null },
        placementTest: null,
        documents: [],
        note: null,
      },
      {
        name: "General",
        level: null,
        age: null,
        placementTest: null,
        documents: [],
        note: null,
      },
    ]);
  });

  it("returns no rows when there is no course", () => {
    expect(requirementRows([])).toEqual([]);
  });

  it("treats a course with only a maximum age as having an age rule", () => {
    expect(
      requirementRows([course({ minAge: null, maxAge: 17 })])[0].age,
    ).toEqual({
      min: null,
      max: 17,
    });
  });
});

describe("requirements the school published", () => {
  const withReq = course({
    requirements: {
      noteEn: "Bring your passport.",
      noteAr: "أحضر جواز سفرك.",
      requiresPlacementTest: true,
      documents: ["Passport", "Proof of funds"],
    },
  });

  it("carries the placement test, the documents and the note in the reader's language", () => {
    expect(requirementRows([withReq], "en")[0]).toMatchObject({
      placementTest: true,
      documents: ["Passport", "Proof of funds"],
      note: "Bring your passport.",
    });
    expect(requirementRows([withReq], "ar")[0].note).toBe("أحضر جواز سفرك.");
  });

  it("falls back to the other language's note rather than hiding it", () => {
    const onlyEn = course({
      requirements: {
        noteEn: "English only",
        noteAr: null,
        requiresPlacementTest: false,
        documents: [],
      },
    });
    expect(requirementRows([onlyEn], "ar")[0].note).toBe("English only");
    expect(requirementRows([onlyEn], "ar")[0].placementTest).toBe(false);
  });
});

describe("intakeRows", () => {
  it("lists published start dates soonest first and skips courses without any", () => {
    const rows = intakeRows(
      [
        course({
          name: "A",
          intakes: [
            { startsOn: "2027-03-08", endsOn: null, placesNote: null },
            { startsOn: "2027-01-11", endsOn: null, placesNote: null },
          ],
        }),
        course({ name: "B" }),
      ],
      "2026-11-06",
    );
    expect(rows).toEqual([
      { name: "A", dates: ["2027-01-11", "2027-03-08"], note: null },
    ]);
  });

  const at = (startsOn: string) => ({
    startsOn,
    endsOn: null,
    placesNote: null,
  });

  it("drops start dates before today and keeps today itself", () => {
    const rows = intakeRows(
      [
        course({
          name: "A",
          intakes: [at("2026-11-05"), at("2026-11-06"), at("2026-11-07")],
        }),
      ],
      "2026-11-06",
    );
    expect(rows).toEqual([
      { name: "A", dates: ["2026-11-06", "2026-11-07"], note: null },
    ]);
  });

  it("returns nothing when every date is in the past (the empty state shows)", () => {
    expect(
      intakeRows(
        [
          course({ name: "A", intakes: [at("2025-01-06"), at("2026-11-05")] }),
          course({ name: "B", intakes: [at("2024-09-02")] }),
        ],
        "2026-11-06",
      ),
    ).toEqual([]);
  });

  it("drops only the course whose dates are all past, and compares plain YYYY-MM-DD text", () => {
    const rows = intakeRows(
      [
        course({ name: "Old", intakes: [at("2026-02-01")] }),
        course({ name: "New", intakes: [at("2026-12-01"), at("2026-01-05")] }),
      ],
      "2026-11-06",
    );
    expect(rows.map((r) => r.name)).toEqual(["New"]);
    expect(rows[0].dates).toEqual(["2026-12-01"]);
  });

  it("drops anything that is not a real YYYY-MM-DD date", () => {
    const rows = intakeRows(
      [
        course({
          name: "A",
          intakes: ["", "abc", "2026-13-45", "20270101", "2027-1-1"].map(at),
        }),
        course({ name: "B", intakes: [at("2027-01-11"), at("2027-02-30x")] }),
      ],
      "2026-11-06",
    );
    expect(rows).toEqual([{ name: "B", dates: ["2027-01-11"], note: null }]);
  });

  it("uses today's UTC date when none is given (clock fixed, so midnight cannot move it)", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-11-06T23:59:59Z"));
      const rows = intakeRows([
        course({
          name: "A",
          intakes: [at("2026-11-05"), at("2026-11-06"), at("2026-11-07")],
        }),
      ]);
      expect(rows[0].dates).toEqual(["2026-11-06", "2026-11-07"]);
    } finally {
      vi.useRealTimers();
    }
  });
});
