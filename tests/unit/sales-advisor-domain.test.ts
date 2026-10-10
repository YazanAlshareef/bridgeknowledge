import { describe, expect, it } from "vitest";

import {
  ageFits,
  briefSchema,
  canSearch,
  checkNarrative,
  durationFits,
  humanReviewReasons,
  levelAtLeast,
  missingInformation,
} from "@/server/domain/sales-advisor";

const ids = ["school-a", "school-b"];
const facts = JSON.stringify({
  prices: [{ lowestPriceMinor: 24000 }],
  weeks: 4,
});
const reply = (over: object) =>
  JSON.stringify({
    summary: "Both schools offer general English.",
    picks: [{ schoolId: "school-a", why: "It offers general English." }],
    ...over,
  });

describe("briefSchema", () => {
  it("normalises country and currency and fills the language", () => {
    const parsed = briefSchema.parse({
      country: "GB",
      budget: { amountMinor: 30000, currency: "gbp", unit: "per_week" },
    });
    expect(parsed).toMatchObject({
      locale: "en",
      country: "gb",
      budget: { currency: "GBP" },
    });
  });

  it.each([
    [{ country: "gbr" }],
    [{ budget: { amountMinor: 10.5, currency: "GBP", unit: "per_week" } }],
    [{ budget: { amountMinor: 0, currency: "GBP", unit: "per_week" } }],
    [{ budget: { amountMinor: 100, currency: "GBP", unit: "per_year" } }],
    [{ level: "D9" }],
    [{ startMonth: "2026-13" }],
    [{ age: 2 }],
    [{ goals: "x".repeat(501) }],
    [{ unknownField: 1 }],
  ])("refuses %j", (input) => {
    expect(briefSchema.safeParse(input).success).toBe(false);
  });
});

describe("missing information", () => {
  it("lists what to ask, country first, and only a country allows a search", () => {
    const empty = briefSchema.parse({});
    expect(missingInformation(empty)).toEqual([
      "country",
      "courseType",
      "level",
      "budget",
      "startMonth",
    ]);
    expect(canSearch(empty)).toBe(false);
    const some = briefSchema.parse({ country: "ca", level: "B1" });
    expect(missingInformation(some)).toEqual([
      "courseType",
      "budget",
      "startMonth",
    ]);
    expect(canSearch(some)).toBe(true);
  });
});

describe("human review", () => {
  it.each([
    ["Will I get a student visa?", ["visa"]],
    ["I want a refund", ["refund"]],
    ["Can you guarantee a place?", ["guarantee"]],
    ["How do I pay the deposit", ["payment"]],
    ["What is the status of my application", ["application_status"]],
    ["هل تضمنون القبول", ["guarantee"]],
    ["أحتاج تأشيرة", ["visa"]],
    ["I'd like to complain", ["complaint"]],
  ])("%s -> %j", (goals, expected) => {
    expect(humanReviewReasons({ goals })).toEqual(
      expect.arrayContaining(expected),
    );
  });

  it("does not flag an ordinary goal", () => {
    expect(
      humanReviewReasons({
        goals: "I want to improve my speaking before university",
      }),
    ).toEqual([]);
    expect(humanReviewReasons({})).toEqual([]);
  });
});

describe("fit checks", () => {
  it("level: a missing minimum is open to everyone", () => {
    expect(levelAtLeast("A2", null)).toBe(true);
    expect(levelAtLeast("A2", "B1")).toBe(false);
    expect(levelAtLeast("B1", "B1")).toBe(true);
    expect(levelAtLeast("C1", "B2")).toBe(true);
  });

  it("age: open sides stay open, and a null range means no limit", () => {
    expect(ageFits({ age: 15 }, { ageRange: null })).toBe(true);
    expect(ageFits({ age: 15 }, { ageRange: { min: 16, max: null } })).toBe(
      false,
    );
    expect(ageFits({ age: 16 }, { ageRange: { min: 16, max: null } })).toBe(
      true,
    );
    expect(ageFits({ age: 30 }, { ageRange: { min: null, max: 17 } })).toBe(
      false,
    );
    expect(ageFits({}, { ageRange: { min: 16, max: 17 } })).toBe(true);
  });

  it("duration: inside min and max, with an open maximum", () => {
    expect(
      durationFits({ durationWeeks: 2 }, { weeks: { min: 4, max: 12 } }),
    ).toBe(false);
    expect(
      durationFits({ durationWeeks: 8 }, { weeks: { min: 4, max: 12 } }),
    ).toBe(true);
    expect(
      durationFits({ durationWeeks: 60 }, { weeks: { min: 4, max: null } }),
    ).toBe(true);
    expect(
      durationFits({ durationWeeks: 13 }, { weeks: { min: 4, max: 12 } }),
    ).toBe(false);
    expect(durationFits({}, { weeks: { min: 4, max: 12 } })).toBe(true);
  });
});

describe("checkNarrative", () => {
  it("accepts wording that adds nothing", () => {
    const result = checkNarrative(reply({}), ids, facts);
    expect(result.ok).toBe(true);
  });

  it("sees through invisible characters, diacritics and other scripts' digits", () => {
    const zw = "\u200b";
    const cases: [string, string][] = [
      [reply({ summary: `gua${zw}rantee a place` }), "promise"],
      [reply({ summary: "ضَمَان القبول" }), "promise"],
      [reply({ summary: `1${zw}2${zw}0${zw}0 only` }), "new_number"],
      [reply({ summary: "कीमत ५०० है" }), "foreign_digits"],
      [reply({ summary: "Fullwidth ９９ places" }), "new_number"],
      [reply({ summary: "You'll get a place for sure" }), "promise"],
      [reply({ summary: "Apply at https://x.example now" }), "contact_or_link"],
      [reply({ summary: "Write to admissions@x.example" }), "contact_or_link"],
      [reply({ summary: "Call 0501234567 today" }), "contact_or_link"],
    ];
    for (const [text, why] of cases) {
      expect(checkNarrative(text, ids, facts)).toEqual({
        ok: false,
        reason: why,
      });
    }
  });

  it("digits that exist only in an id or a name do not make a number known", () => {
    // `facts` is the list of figures shown; an id such as 4f9c0050 is not in it.
    const text = reply({ summary: "Room 50 is ready" });
    expect(checkNarrative(text, ids, "24000 4")).toEqual({
      ok: false,
      reason: "new_number",
    });
    expect(checkNarrative(text, ids, "24000 50").ok).toBe(true);
  });

  it("accepts a number that is in the facts", () => {
    const text = reply({
      picks: [{ schoolId: "school-a", why: "From 24000 for 4 weeks." }],
    });
    expect(checkNarrative(text, ids, facts).ok).toBe(true);
  });

  it.each([
    ["not json", "not_json"],
    [JSON.stringify({ summary: "x" }), "shape"],
    [JSON.stringify({ summary: "x", picks: [], extra: 1 }), "shape"],
    [reply({ picks: [{ schoolId: "school-z", why: "x" }] }), "unknown_school"],
    [
      reply({
        picks: [
          { schoolId: "school-a", why: "x" },
          { schoolId: "school-a", why: "y" },
        ],
      }),
      "unknown_school",
    ],
    [reply({ summary: "Only 7 places left." }), "new_number"],
    // Arabic-Indic digits are the same numbers and are not a way round the check.
    [reply({ summary: "تبقى ٧ أماكن" }), "new_number"],
    [reply({ summary: "You will be accepted." }), "promise"],
    [reply({ summary: "Guaranteed admission." }), "promise"],
    [reply({ summary: "100% safe." }), "promise"],
  ])("rejects %s", (text, why) => {
    const result = checkNarrative(text, ids, facts);
    expect(result).toEqual({ ok: false, reason: why });
  });
});
