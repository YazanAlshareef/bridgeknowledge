import { describe, expect, it } from "vitest";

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
    const rows = intakeRows([
      course({
        name: "A",
        intakes: [
          { startsOn: "2027-03-08", endsOn: null, placesNote: null },
          { startsOn: "2027-01-11", endsOn: null, placesNote: null },
        ],
      }),
      course({ name: "B" }),
    ]);
    expect(rows).toEqual([
      { name: "A", dates: ["2027-01-11", "2027-03-08"], note: null },
    ]);
  });
});
