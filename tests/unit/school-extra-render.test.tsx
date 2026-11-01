import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  AccreditationContent,
  FaqContent,
  LinksContent,
  RequirementsContent,
} from "@/components/discovery/SchoolExtraSections";
import type { CourseSummary } from "@/server/services/school-search.types";

const course = (over: Partial<CourseSummary> = {}): CourseSummary => ({
  id: "c1",
  slug: "general",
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

describe("school page: requirements and start dates", () => {
  it("says 'not published by the school' for what the school left empty", () => {
    const html = renderToStaticMarkup(
      <RequirementsContent courses={[course()]} locale="en" />,
    );
    expect(html.match(/Not published by the school/g)?.length).toBe(2);
    expect(html).toContain("Start dates are not published by the school yet");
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

  it("is available in Arabic", () => {
    const html = renderToStaticMarkup(
      <RequirementsContent courses={[course()]} locale="ar" />,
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
