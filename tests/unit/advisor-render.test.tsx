import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ADVISOR_COPY } from "@/components/advisor/advisor-copy";
import { AdvisorResultView } from "@/components/advisor/AdvisorResultView";
import type {
  AdvisorResult,
  AdvisorSchool,
} from "@/server/services/sales-advisor.service";

const school = (over: Partial<AdvisorSchool> = {}): AdvisorSchool => ({
  id: "s1",
  slug: "oak-school",
  name: "Oak School",
  cityEn: "London",
  cityAr: null,
  countryEn: "United Kingdom",
  countryAr: "المملكة المتحدة",
  accreditationsListedBySchool: ["English UK"],
  prices: [{ currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 }],
  courseTypes: ["general_english"],
  minEntryLevel: null,
  matches: [
    { kind: "country" },
    { kind: "level", minEntryLevel: null },
    {
      kind: "budget",
      currency: "GBP",
      unit: "per_week",
      lowestPriceMinor: 24000,
      budgetMinor: 30000,
    },
  ],
  unknowns: ["start_dates"],
  ...over,
});

const base: AdvisorResult = {
  executionId: "e1",
  outcome: "recommendations",
  unavailableReason: null,
  questions: [],
  schools: [school()],
  excluded: [],
  relaxations: [],
  narrative: {
    source: "template",
    text: "One school in the catalogue fits what you told us.",
    picks: [{ schoolId: "s1", why: "Oak School is in the country you chose." }],
    model: null,
  },
  humanReview: [],
  notices: ["start_dates_not_in_catalogue", "no_model_connected"],
};

const html = (result: AdvisorResult, locale: "en" | "ar" = "en") =>
  renderToStaticMarkup(<AdvisorResultView result={result} locale={locale} />);

describe("AdvisorResultView", () => {
  it("shows a school with why it fits, what is not known, and the school's own accreditations as claims", () => {
    const out = html(base);
    expect(out).toContain("Oak School");
    expect(out).toContain('href="/schools/oak-school"');
    expect(out).toContain(ADVISOR_COPY.en.unknowns.start_dates);
    expect(out).toContain(ADVISOR_COPY.en.results.accreditations);
    expect(out).toContain("not verified by us");
    expect(out).toContain("English UK");
    // Money is formatted from minor units, with its unit.
    expect(out).toMatch(/£240\.00/);
    expect(out).toContain("per week");
  });

  it("names each school in its 'view' link so repeated links are told apart", () => {
    const two = {
      ...base,
      schools: [
        school(),
        school({ id: "s2", slug: "elm-school", name: "Elm School" }),
      ],
    };
    for (const locale of ["en", "ar"] as const) {
      const out = html(two, locale);
      const view = ADVISOR_COPY[locale].results.view;
      // The visible words stay first ("label in name"), then the school.
      expect(out).toContain(`aria-label="${view}: Oak School"`);
      expect(out).toContain(`aria-label="${view}: Elm School"`);
    }
  });

  it("says plainly that no model is connected and that start dates are unknown", () => {
    const out = html(base);
    expect(out).toContain(ADVISOR_COPY.en.notices.no_model_connected);
    expect(out).toContain(ADVISOR_COPY.en.notices.start_dates_not_in_catalogue);
    expect(out).toContain(ADVISOR_COPY.en.results.wording.template);
  });

  it("labels wording from a mock as a test, not a model", () => {
    const out = html({
      ...base,
      narrative: { ...base.narrative!, source: "model", model: "mock" },
    });
    expect(out).toContain(ADVISOR_COPY.en.results.mock);
  });

  it("promises nothing: no guarantee, approval or admission language", () => {
    for (const locale of ["en", "ar"] as const) {
      const out = html(base, locale);
      expect(out).not.toMatch(
        /guarantee|guaranteed|you will be accepted|approved/i,
      );
    }
  });

  it("asks the missing questions", () => {
    const out = html({
      ...base,
      outcome: "need_more_info",
      questions: ["country", "budget"],
      schools: [],
      narrative: null,
    });
    expect(out).toContain(ADVISOR_COPY.en.questions.country);
    expect(out).toContain(ADVISOR_COPY.en.questions.budget);
    expect(out).not.toContain("Oak School");
  });

  it("explains an empty result with what would change it, and what was left out", () => {
    const out = html({
      ...base,
      outcome: "no_match",
      schools: [],
      narrative: null,
      relaxations: [{ dropped: "budget", count: 3 }],
      excluded: [{ name: "Junior Academy", reason: "age" }],
    });
    expect(out).toContain(ADVISOR_COPY.en.results.noMatch);
    expect(out).toContain("Without your budget: 3 schools.");
    expect(out).toContain("Junior Academy");
  });

  it("tells a visitor when the advisor is paused, and offers the ordinary search", () => {
    const out = html({
      ...base,
      outcome: "unavailable",
      unavailableReason: "paused",
      schools: [],
      narrative: null,
      notices: [],
    });
    expect(out).toContain(ADVISOR_COPY.en.results.unavailable.paused);
    expect(out).toContain('href="/schools"');
  });

  it("sends a visa or refund question to a person", () => {
    const out = html({ ...base, humanReview: ["visa"] });
    expect(out).toContain(ADVISOR_COPY.en.results.person);
  });

  it("renders in Arabic", () => {
    const out = html(base, "ar");
    expect(out).toContain(ADVISOR_COPY.ar.results.heading);
    expect(out).toContain(ADVISOR_COPY.ar.notices.start_dates_not_in_catalogue);
    expect(out).toContain("المملكة المتحدة");
  });

  it("has an Arabic string for every English one", () => {
    const keys = (value: unknown, path = ""): string[] =>
      typeof value === "object" && value !== null
        ? Object.entries(value).flatMap(([k, v]) => keys(v, `${path}.${k}`))
        : [path];
    expect(keys(ADVISOR_COPY.ar).sort()).toEqual(keys(ADVISOR_COPY.en).sort());
  });
});
