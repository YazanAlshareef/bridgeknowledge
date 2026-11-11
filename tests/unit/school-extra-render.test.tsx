import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  AccreditationContent,
  FaqContent,
  LinksContent,
  RequirementsContent,
} from "@/components/discovery/SchoolExtraSections";
import { SCHOOL_EXTRA_COPY } from "@/components/discovery/school-extra-copy";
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
  it("labels a claim as the school's own and never as recognised or verified", () => {
    const html = renderToStaticMarkup(
      <AccreditationContent
        accreditations={["ELT Council Malta"]}
        locale="en"
      />,
    );
    expect(html).toContain("ELT Council Malta");
    expect(html).toContain("Reported by the school");
    expect(html).toContain("None are checked yet");
    expect(html.toLowerCase()).not.toContain("recognised");
    expect(html.toLowerCase()).not.toContain("recognized");
  });

  it("says so when the school reported nothing", () => {
    const html = renderToStaticMarkup(
      <AccreditationContent accreditations={[]} locale="en" />,
    );
    expect(html).toContain("This school has not reported any accreditation.");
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
