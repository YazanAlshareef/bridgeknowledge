import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  AccreditationContent,
  FaqContent,
  LinksContent,
  RequirementsContent,
} from "@/components/discovery/SchoolExtraSections";
import { SCHOOL_EXTRA_COPY } from "@/components/discovery/school-extra-copy";
import type { AccreditationRecord } from "@/server/services/school-search.types";
import { course } from "./school-page-fixtures";

describe("school page: requirements and start dates", () => {
  it("says 'not published by the school' for what the school left empty", () => {
    const html = renderToStaticMarkup(
      <RequirementsContent courses={[course({ minAge: null })]} locale="en" />,
    );
    expect(html.match(/Not published by the school/g)?.length).toBe(2);
    expect(html).toContain("Start dates are not listed here");
  });

  it("shows a published level and age range", () => {
    const html = renderToStaticMarkup(
      <RequirementsContent
        courses={[course({ minEnglishLevel: "B1", minAge: 16, maxAge: 30 })]}
        locale="en"
      />,
    );
    expect(html).toContain("B1");
    expect(html).toContain("16 to 30");
    expect(html).not.toContain("Not published by the school</dd>");
  });

  it("shows the start dates, placement test and documents when the school published them", () => {
    const html = renderToStaticMarkup(
      <RequirementsContent
        courses={[
          course({
            name: "General English",
            intakes: [
              { startsOn: "2099-03-08", endsOn: null, placesNote: null },
              { startsOn: "2099-01-11", endsOn: null, placesNote: null },
            ],
            requirements: {
              noteEn: null,
              noteAr: null,
              requiresPlacementTest: true,
              documents: ["Passport"],
            },
          }),
        ]}
        locale="en"
      />,
    );
    expect(html).toContain("11 January 2099, 8 March 2099");
    expect(html).toContain("Dates the school published");
    expect(html).not.toContain("Start dates are not published");
    expect(html).toContain("Required");
    expect(html).toContain("Passport");
  });

  it("keeps Western digits in Arabic dates", () => {
    const html = renderToStaticMarkup(
      <RequirementsContent
        courses={[
          course({
            intakes: [
              { startsOn: "2099-01-11", endsOn: null, placesNote: null },
            ],
          }),
        ]}
        locale="ar"
      />,
    );
    expect(html).toContain("2099");
    expect(html).not.toMatch(/[٠-٩]/);
  });

  it("shows the 'not published yet' empty state when every published date is in the past (EN and AR)", () => {
    const past = course({
      intakes: [
        { startsOn: "2020-01-06", endsOn: null, placesNote: null },
        { startsOn: "2021-09-06", endsOn: null, placesNote: null },
      ],
    });
    const en = renderToStaticMarkup(
      <RequirementsContent courses={[past]} locale="en" />,
    );
    expect(en).toContain(
      "Start dates are not listed here. See the school&#x27;s own page for dates.",
    );
    expect(en).not.toMatch(/which Monday/i);
    expect(en).not.toContain("Dates the school published");
    expect(en).not.toContain("2020");
    const ar = renderToStaticMarkup(
      <RequirementsContent courses={[past]} locale="ar" />,
    );
    expect(ar).toContain(SCHOOL_EXTRA_COPY.ar.requirements.startDates);
    expect(ar).not.toContain(SCHOOL_EXTRA_COPY.ar.requirements.startDatesNote);
    expect(ar).not.toContain("2020");
  });

  it("links the school's own page and shows an intake note when there are no dates", () => {
    const noDates = course({ intakeNote: "Fixed sessions: 22 Feb 2027." });
    const html = renderToStaticMarkup(
      <RequirementsContent
        courses={[noDates]}
        locale="en"
        websiteUrl="https://school.example/dates"
      />,
    );
    expect(html).toContain('href="https://school.example/dates"');
    expect(html).toContain("Fixed sessions: 22 Feb 2027.");
    const none = renderToStaticMarkup(
      <RequirementsContent courses={[course()]} locale="en" />,
    );
    expect(none).not.toContain("<a ");
  });

  it("lists only the future dates when a school has both", () => {
    const html = renderToStaticMarkup(
      <RequirementsContent
        courses={[
          course({
            intakes: [
              { startsOn: "2020-01-06", endsOn: null, placesNote: null },
              { startsOn: "2099-01-11", endsOn: null, placesNote: null },
            ],
          }),
        ]}
        locale="en"
      />,
    );
    expect(html).toContain("11 January 2099");
    expect(html).not.toContain("6 January 2020");
  });

  it("is available in Arabic", () => {
    const html = renderToStaticMarkup(
      <RequirementsContent courses={[course({ minAge: null })]} locale="ar" />,
    );
    expect(html).toContain("لم ينشره المعهد");
  });
});

describe("school page: accreditation", () => {
  const checked: AccreditationRecord = {
    body: "Eaquals",
    kind: "quality",
    registrationNumber: null,
    registerUrl: "https://eaquals.example/members/thames",
    registerShows: "Listed as an accredited member",
    checkedOn: "2026-03-04",
    confidence: "verified",
  };
  const claim: AccreditationRecord = {
    body: "British Council",
    kind: "claim_unverified",
    registrationNumber: null,
    registerUrl: null,
    registerShows: null,
    checkedOn: null,
    confidence: "unverified",
  };
  const registration: AccreditationRecord = {
    body: "CRICOS",
    kind: "registration",
    registrationNumber: "00123K",
    registerUrl: "https://cricos.example/00123K",
    registerShows: "Registered to enrol international students",
    checkedOn: "2026-03-05",
    confidence: "verified",
  };
  const render = (
    records: AccreditationRecord[],
    locale: "en" | "ar" = "en",
    accreditations: string[] = [],
  ) =>
    renderToStaticMarkup(
      <AccreditationContent
        accreditations={accreditations}
        records={records}
        locale={locale}
      />,
    );

  it("labels a legacy claim as the school's own and does not say it is checked", () => {
    const html = render([], "en", ["ELT Council Malta"]);
    expect(html).toContain("ELT Council Malta");
    expect(html).toContain("Reported by this school");
    expect(html).not.toContain("None are checked yet");
    expect(html).not.toMatch(/checked/i);
    expect(html.toLowerCase()).not.toContain("recognised");
    expect(html.toLowerCase()).not.toContain("recognized");
  });

  it("says so when the school reported nothing", () => {
    const html = render([]);
    expect(html).toContain("This school has not reported any accreditation.");
  });

  it("shows a checked record with its register facts, date and external link", () => {
    const html = render([checked]);
    expect(html).toContain("Eaquals");
    expect(html).toContain("Listed as an accredited member");
    expect(html).toContain("4 March 2026");
    expect(html).toContain('href="https://eaquals.example/members/thames"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain("(opens in a new tab)");
    expect(html).toContain("Checked against the issuing body");
    expect(html).toContain("Listed by this body");
    expect(html).not.toContain("Government registration");
    // Quality-kind rows include verified government registers: no quality claim.
    expect(html).not.toMatch(/quality/i);
    // A checked record is not also listed as the school's own word.
    expect(html).not.toContain("Reported by this school");
  });

  it("keeps a claim-only record a claim, with the warning badge and no checked wording", () => {
    const html = render([claim]);
    expect(html).toContain("British Council");
    expect(html).toContain("Reported by this school");
    expect(html).not.toMatch(/checked/i);
    expect(html).not.toContain("<a ");
  });

  it("never lets confidence verified lift a non-quality claim out of claims", () => {
    // The database forbids this row; the page must not depend on that.
    const html = render([{ ...claim, confidence: "verified" }]);
    expect(html).toContain("Reported by this school");
    expect(html).not.toMatch(/checked/i);
  });

  it("does not call a quality record checked unless its confidence is verified", () => {
    const html = render([
      { ...checked, confidence: "reported", checkedOn: null },
    ]);
    expect(html).toContain("Reported by this school");
    expect(html).not.toMatch(/checked/i);
    expect(html).not.toContain("<a ");
  });

  it("separates the checked from the reported when a school has both", () => {
    const html = render([claim, checked], "en", ["British Council"]);
    expect(html.indexOf("Eaquals")).toBeGreaterThan(-1);
    expect(html.indexOf("Checked against")).toBeLessThan(
      html.indexOf("Reported by this school"),
    );
    // The legacy name that a record already covers is not listed twice.
    expect(html.match(/British Council/g)?.length).toBe(1);
  });

  it("lists a body once when two unchecked records and the legacy list name it, with no duplicate-key warning", () => {
    const errors: unknown[][] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...a) => {
      errors.push(a);
    });
    const html = render(
      [claim, { ...claim, kind: "quality", confidence: "reported" }],
      "en",
      ["British Council"],
    );
    spy.mockRestore();
    expect(html.match(/British Council/g)?.length).toBe(1);
    expect(errors).toEqual([]);
  });

  it("still lists a legacy claim that no record covers", () => {
    const html = render([checked], "en", ["ELT Council Malta"]);
    expect(html).toContain("ELT Council Malta");
    expect(html).toContain("Reported by this school");
  });

  it("shows a checked registration with its number, as a registration and not as accreditation", () => {
    const html = render([registration]);
    expect(html).toContain("00123K");
    expect(html).toContain(
      "Government registration: a register entry, not a quality measure",
    );
    expect(html).not.toContain("Listed by this body");
    expect(html).toContain("Registration number");
    expect(html).toContain("5 March 2026");
    expect(html).toContain('href="https://cricos.example/00123K"');
  });

  it("drops an unsafe register link instead of rendering it", () => {
    const html = render([{ ...checked, registerUrl: "javascript:alert(1)" }]);
    expect(html).not.toContain("javascript:");
  });

  it("uses no word that says Bridge Knowledge approves, guarantees or officially verifies", () => {
    const html = render([checked, claim, registration]).toLowerCase();
    for (const word of ["verified", "approved", "official", "guarantee"]) {
      expect(html).not.toContain(word);
    }
  });

  it("renders in Arabic, right to left in meaning, with Arabic labels and a localised date", () => {
    const html = render([checked, claim, registration], "ar");
    const copy = SCHOOL_EXTRA_COPY.ar.accreditation;
    expect(html).toContain(copy.checkedHeading);
    expect(html).toContain(copy.claimHeading);
    expect(html).toContain(copy.kindQuality);
    expect(html).toContain(copy.kindRegistration);
    expect(html).toContain(copy.registrationNumber);
    expect(html).toContain("(يفتح في تبويب جديد)");
    expect(html).toContain("2026");
    expect(html).not.toMatch(/[٠-٩]/);
    for (const english of [
      "Checked",
      "Reported by",
      "Registration number",
      "Checked on",
      "opens in a new tab",
    ]) {
      expect(html).not.toContain(english);
    }
    // Free text from the record is isolated so it cannot reorder the line.
    expect(html).toContain("<bdi>Eaquals</bdi>");
    expect(html).toContain("<bdi>Listed as an accredited member</bdi>");
    expect(html).not.toMatch(/\b(ml|mr|pl|pr|left|right)-/);
  });

  it("answers the FAQ about checking truthfully in both languages", () => {
    for (const locale of ["en", "ar"] as const) {
      const faq = SCHOOL_EXTRA_COPY[locale].faq.items[1];
      expect(faq.a).not.toMatch(/^(Not yet|ليس بعد)/);
      expect(faq.a).not.toMatch(/for some schools|لبعض المعاهد/i);
    }
  });
});

describe("school page: links and questions", () => {
  it("links the school's own website, or says there is none", () => {
    const withSite = renderToStaticMarkup(
      <LinksContent websiteUrl="https://school.example/" locale="en" />,
    );
    expect(withSite).toContain('href="https://school.example/"');
    const without = renderToStaticMarkup(
      <LinksContent websiteUrl={null} locale="en" />,
    );
    expect(without).toContain("has not given a website address");
  });

  it("does not link an address that is not http(s)", () => {
    const html = renderToStaticMarkup(
      <LinksContent websiteUrl="javascript:alert(1)" locale="en" />,
    );
    expect(html).not.toContain("javascript:");
  });

  it("answers four questions in each language", () => {
    expect(renderToStaticMarkup(<FaqContent locale="en" />)).toContain(
      "Are these prices final?",
    );
    expect(renderToStaticMarkup(<FaqContent locale="ar" />)).toContain(
      "هل هذه الأسعار نهائية؟",
    );
  });
});
