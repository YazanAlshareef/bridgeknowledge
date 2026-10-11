import { describe, expect, it } from "vitest";

import {
  ageOn,
  buildDraft,
  canTransitionEnquiry,
  checkEnquiry,
  draftIsCurrent,
  enquiryFlags,
  hasPlaceholder,
  type EnquiryFacts,
} from "@/server/domain/admissions";

const facts: EnquiryFacts = {
  reference: "BK-TEST0001",
  applicationStatus: "submitted",
  schoolName: "Test College",
  cityName: "Oxford",
  countryName: "United Kingdom",
  schoolPublished: true,
  courseName: "General English",
  coursePublished: true,
  minWeeks: 2,
  maxWeeks: 24,
  minAge: 16,
  maxAge: null,
  minEnglishLevel: "A2",
  durationWeeks: 8,
  intendedStartDate: "2027-01-11",
  studentDateOfBirth: "2000-05-01",
  studentEnglishLevel: "B1",
  today: "2026-10-11",
};

describe("ageOn", () => {
  it("counts whole years and respects the birthday", () => {
    expect(ageOn("2000-05-01", "2027-01-11")).toBe(26);
    expect(ageOn("2000-05-01", "2027-05-01")).toBe(27);
    expect(ageOn("2000-05-02", "2027-05-01")).toBe(26);
  });
});

describe("checkEnquiry", () => {
  it("raises no flag when everything is held and fits", () => {
    expect(checkEnquiry(facts)).toEqual([]);
  });

  it("flags what the platform does not hold", () => {
    const flags = checkEnquiry({
      ...facts,
      intendedStartDate: null,
      durationWeeks: null,
      studentDateOfBirth: null,
      studentEnglishLevel: null,
    });
    expect(flags).toEqual(
      expect.arrayContaining([
        "start_date_missing",
        "duration_missing",
        "age_unknown",
        "english_level_unknown",
      ]),
    );
  });

  it("does not ask for an age or level the course does not use", () => {
    const flags = checkEnquiry({
      ...facts,
      minAge: null,
      maxAge: null,
      minEnglishLevel: null,
      studentDateOfBirth: null,
      studentEnglishLevel: null,
    });
    expect(flags).toEqual([]);
  });

  it("flags what conflicts with the catalogue", () => {
    expect(checkEnquiry({ ...facts, durationWeeks: 1 })).toContain(
      "duration_out_of_range",
    );
    expect(checkEnquiry({ ...facts, durationWeeks: 30 })).toContain(
      "duration_out_of_range",
    );
    expect(
      checkEnquiry({ ...facts, studentDateOfBirth: "2015-01-01" }),
    ).toContain("age_out_of_range");
    expect(checkEnquiry({ ...facts, studentEnglishLevel: "A1" })).toContain(
      "english_level_below_minimum",
    );
    expect(
      checkEnquiry({ ...facts, intendedStartDate: "2026-01-01" }),
    ).toContain("start_date_in_past");
    expect(checkEnquiry({ ...facts, coursePublished: false })).toContain(
      "course_not_published",
    );
    expect(checkEnquiry({ ...facts, schoolPublished: false })).toContain(
      "school_not_published",
    );
    expect(
      checkEnquiry({ ...facts, applicationStatus: "withdrawn" }),
    ).toContain("application_not_active");
  });
});

describe("buildDraft", () => {
  const draft = buildDraft(facts);

  it("is deterministic", () => {
    expect(buildDraft(facts)).toEqual(draft);
  });

  it("uses the catalogue and application facts it was given", () => {
    expect(draft.subject).toContain("General English");
    expect(draft.subject).toContain("Test College");
    expect(draft.body).toContain("2027-01-11");
    expect(draft.body).toContain("8 weeks");
    expect(draft.body).toContain("a minimum age of 16");
    expect(draft.body).toContain("a minimum English level of A2");
    expect(draft.body).toContain("2 to 24 weeks");
  });

  it("asks the college to confirm and never states a requirement, availability or outcome", () => {
    expect(draft.body).toMatch(/Please tell us if any of this is out of date/);
    expect(draft.body).toMatch(/Whether the course is available/);
    for (const claim of [
      /guarantee/i,
      /\bwe confirm\b/i,
      /has been accepted/i,
      /is accepted/i,
      /offer (has been|is) /i,
      /you must/i,
      /requires? /i,
    ]) {
      expect(draft.body, String(claim)).not.toMatch(claim);
    }
  });

  it("holds no student name, birth date or contact: staff add what they share", () => {
    expect(draft.body).not.toContain("2000-05-01");
    expect(draft.body).not.toMatch(/@/);
    expect(hasPlaceholder(draft.body)).toBe(true);
    expect(draft.body).toContain("[student name: staff to add]");
  });

  it("says 'not yet decided' rather than inventing a date or length", () => {
    const open = buildDraft({
      ...facts,
      intendedStartDate: null,
      durationWeeks: null,
    });
    expect(open.body).toContain("Requested start: not yet decided");
    expect(open.body).toContain("Requested length: not yet decided");
  });

  it("only mentions limits the catalogue holds", () => {
    const bare = buildDraft({
      ...facts,
      minAge: null,
      maxAge: null,
      minEnglishLevel: null,
      maxWeeks: null,
    });
    expect(bare.body).not.toMatch(/minimum age|maximum age|English level/);
    expect(bare.body).toContain("at least 2 weeks");
  });
});

describe("hasPlaceholder", () => {
  it("sees an unfilled mark and not a filled one", () => {
    expect(hasPlaceholder("Dear X, [your name: staff to add]")).toBe(true);
    expect(hasPlaceholder("Dear X, kind regards, Sara")).toBe(false);
  });
});

describe("canTransitionEnquiry", () => {
  it("allows the working path and withdrawing an approval", () => {
    expect(canTransitionEnquiry("drafted", "approved")).toBe(true);
    expect(canTransitionEnquiry("approved", "sent")).toBe(true);
    expect(canTransitionEnquiry("sent", "response_received")).toBe(true);
    expect(canTransitionEnquiry("approved", "drafted")).toBe(true);
  });
  it("refuses to send what was never approved, or to answer what was never sent", () => {
    expect(canTransitionEnquiry("drafted", "sent")).toBe(false);
    expect(canTransitionEnquiry("needs_info", "sent")).toBe(false);
    expect(canTransitionEnquiry("approved", "response_received")).toBe(false);
    expect(canTransitionEnquiry("closed", "drafted")).toBe(false);
  });
});

describe("a draft that has fallen behind the facts", () => {
  const draft = buildDraft(facts);

  it("is current when nothing moved", () => {
    expect(draftIsCurrent(facts, draft.subject, draft.body)).toBe(true);
    expect(enquiryFlags(facts, draft.subject, draft.body)).toEqual([]);
  });

  it("is out of date when the dates, length, course or college moved", () => {
    for (const moved of [
      { intendedStartDate: "2027-09-01" },
      { durationWeeks: 12 },
      { courseName: "Business English" },
      { schoolName: "Another College" },
    ] as Partial<EnquiryFacts>[]) {
      const now = { ...facts, ...moved };
      expect(
        draftIsCurrent(now, draft.subject, draft.body),
        JSON.stringify(moved),
      ).toBe(false);
      expect(enquiryFlags(now, draft.subject, draft.body)).toContain(
        "draft_out_of_date",
      );
    }
  });

  it("does not mind text staff added around the facts", () => {
    expect(
      draftIsCurrent(facts, draft.subject, `${draft.body}\nP.S. Thank you.`),
    ).toBe(true);
  });
});

describe("subject lines and placeholders", () => {
  it("keeps a catalogue name with a line break on one line", () => {
    const d = buildDraft({
      ...facts,
      courseName: "General\nEnglish\r\nBcc: x@example.test",
    });
    expect(d.subject).not.toMatch(/[\r\n]/);
  });

  it("sees a 'staff to add' mark however the brackets or spaces were edited", () => {
    for (const text of [
      "[name: staff to add]",
      "[name: Staff  to   ADD]",
      "staff to add",
      "[staff\nto add",
    ]) {
      expect(hasPlaceholder(text), text).toBe(true);
    }
    expect(hasPlaceholder("Kind regards, Sara")).toBe(false);
  });
});

describe("very long catalogue names", () => {
  it("keep the subject inside its limit and still read as current", () => {
    const long = {
      ...facts,
      courseName: "C".repeat(200),
      schoolName: "S".repeat(200),
    };
    const d = buildDraft(long);
    expect(d.subject.length).toBeLessThanOrEqual(150);
    expect(draftIsCurrent(long, d.subject, d.body)).toBe(true);
  });
});
