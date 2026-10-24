import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CourseDetailHeader } from "@/components/discovery/CourseDetailHeader";
import { COURSE_COPY } from "@/components/discovery/course-copy";
import { ToastProvider } from "@/components/ui/toast";
import type { CourseDetailResult } from "@/server/services/school-search.types";

import { course } from "./school-page-fixtures";
import { expectLinksStayInLanguage } from "./links";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const school: CourseDetailResult["school"] = {
  id: "s1",
  slug: "a-school",
  name: "A School",
  city: { id: "c1", nameEn: "London", nameAr: "لندن", slug: "london" },
  country: {
    code: "gb",
    nameEn: "United Kingdom",
    nameAr: "المملكة المتحدة",
    slug: "united-kingdom",
  },
  accreditations: ["British Council"],
  coverImageUrl: null,
  coverImageAlt: null,
};

const general = course({
  name: "General English 20",
  slug: "general-20",
  lessonsPerWeek: 20,
  minWeeks: 2,
  maxWeeks: 24,
  minEnglishLevel: "A2",
  minAge: 16,
  priceAmountMinor: 24000,
  enrolmentFeeMinor: 6000,
});

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

describe("CourseDetailHeader", () => {
  it("is the one h1, with the school above it as a link", () => {
    const html = renderToStaticMarkup(
      <CourseDetailHeader course={general} school={school} locale="en" />,
    );
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>[\s\S]*General English 20/);
    expect(html).toContain('href="/schools/a-school"');
    expect(text(html)).toContain("A School");
  });

  it("trails All schools, country, city, school, then the course as the current page", () => {
    const html = renderToStaticMarkup(
      <CourseDetailHeader course={general} school={school} locale="en" />,
    );
    const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(text(nav)).toMatch(
      /All schools\s+United Kingdom\s+London\s+A School\s+General English 20/,
    );
    expect(nav).toContain('href="/schools"');
    expect(nav).toContain('href="/schools?country=gb"');
    expect(nav).toContain('href="/schools?country=gb&amp;city=london"');
    expect(nav).toContain('href="/schools/a-school"');
    expect(nav).toMatch(
      /aria-current="page"[^>]*><bdi>General English 20<\/bdi>/,
    );
  });

  it("isolates each breadcrumb name, so a bracket in an English name stays put in Arabic", () => {
    const html = renderToStaticMarkup(
      <CourseDetailHeader
        course={course({ ...general, name: "IELTS (riyal price)" })}
        school={school}
        locale="ar"
      />,
    );
    const nav = html.match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? "";
    // A school-written name is English: it carries lang="en" (D-0057).
    expect(nav).toContain('<bdi lang="en">IELTS (riyal price)</bdi>');
    expect(nav).toContain('<bdi lang="en">A School</bdi>');
    expect(nav).toContain("<bdi>المملكة المتحدة</bdi>");
  });

  it("keeps each accreditation name whole when the line wraps on a phone", () => {
    const html = renderToStaticMarkup(
      <CourseDetailHeader
        course={general}
        school={{
          ...school,
          accreditations: ["English UK", "British Council"],
        }}
        locale="ar"
      />,
    );
    expect(html).toMatch(
      /<bdi class="[^"]*inline-block[^"]*" lang="en">English UK<\/bdi>/,
    );
    expect(html).toMatch(
      /<bdi class="[^"]*inline-block[^"]*" lang="en">British Council<\/bdi>/,
    );
  });

  it("shows the course type as a badge", () => {
    const html = renderToStaticMarkup(
      <CourseDetailHeader course={general} school={school} locale="en" />,
    );
    expect(text(html)).toContain("General English");
  });

  it("lists the structured facts: lessons, weeks, level, ages, price and unit, fee", () => {
    const html = text(
      renderToStaticMarkup(
        <CourseDetailHeader course={general} school={school} locale="en" />,
      ),
    );
    expect(html).toContain("Lessons a week");
    expect(html).toContain("20");
    expect(html).toContain("2–24 weeks");
    expect(html).toContain("Minimum level");
    expect(html).toContain("A2");
    expect(html).toContain("Ages");
    expect(html).toContain("£240.00");
    expect(html).toContain("/ week");
    expect(html).toContain("Enrolment fee");
    expect(html).toContain("£60.00");
    expect(html).toContain("paid once");
  });

  it("breaks six facts into two even rows of three, not five and one", () => {
    const html = renderToStaticMarkup(
      <CourseDetailHeader course={general} school={school} locale="en" />,
    );
    expect(html).toContain("lg:grid-cols-3");
    expect(html).not.toContain("lg:grid-cols-5");
  });

  it("says no fee is listed rather than showing zero", () => {
    const html = text(
      renderToStaticMarkup(
        <CourseDetailHeader
          course={course({ ...general, enrolmentFeeMinor: 0 })}
          school={school}
          locale="en"
        />,
      ),
    );
    expect(html).toContain("None listed");
    expect(html).not.toContain("£0.00");
  });

  it("states the school's accreditations as the school's own claim", () => {
    const html = text(
      renderToStaticMarkup(
        <CourseDetailHeader course={general} school={school} locale="en" />,
      ),
    );
    expect(html).toContain("Reported by the school");
    expect(html).toContain("British Council");
    expect(html).not.toMatch(/verified/i);
  });

  it("draws a save button for the school when asked, and none otherwise", () => {
    const withSave = renderToStaticMarkup(
      <ToastProvider locale="en">
        <CourseDetailHeader
          course={general}
          school={school}
          locale="en"
          save={{
            signedIn: false,
            saved: false,
            itemIds: [],
            returnTo: "/schools/a-school/courses/general-20",
          }}
        />
      </ToastProvider>,
    );
    expect(withSave).toContain("/login?next=");
    expect(
      renderToStaticMarkup(
        <CourseDetailHeader course={general} school={school} locale="en" />,
      ),
    ).not.toContain("/login?next=");
  });

  it("is Arabic and right to left in Arabic, with Arabic labels", () => {
    const html = renderToStaticMarkup(
      <CourseDetailHeader course={general} school={school} locale="ar" />,
    );
    expect(html).toContain('dir="rtl"');
    expect(text(html)).toContain(COURSE_COPY.ar.facts.price);
    expect(text(html)).toContain("المملكة المتحدة");
    expect(html).toContain('<bdi lang="en">General English 20</bdi>');
  });
});

describe("CourseDetailHeader links (D-0057)", () => {
  it("stay under /ar on an Arabic page, breadcrumbs included", () => {
    const html = renderToStaticMarkup(
      <CourseDetailHeader course={general} school={school} locale="ar" />,
    );
    expect(html).toContain('href="/ar/schools/a-school"');
    expect(html).toContain('href="/ar/schools"');
    expect(html).toContain('href="/ar/schools?country=gb"');
    expectLinksStayInLanguage(html, "ar");
  });
});
