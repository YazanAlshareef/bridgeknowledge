import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ChooseCourse } from "@/components/discovery/ChooseCourse";
import { CourseCard } from "@/components/discovery/CourseCard";
import { CourseName } from "@/components/discovery/CourseName";

import { course } from "./school-page-fixtures";

const ENGLISH = '<bdi dir="ltr" lang="en">General English 20</bdi>';
const AR_TYPE = "لغة إنجليزية عامة";

const named = () =>
  course({ name: "General English 20", courseType: "general_english" });

describe("CourseName (IMP-028)", () => {
  it("is just the school's English title, isolated, on an English page", () => {
    const html = renderToStaticMarkup(
      <CourseName
        name="General English 20"
        courseType="general_english"
        locale="en"
      />,
    );
    expect(html).toBe("<bdi>General English 20</bdi>");
  });

  it("leads with the Arabic type label and keeps the English title in its own isolate on an Arabic page", () => {
    const html = renderToStaticMarkup(
      <CourseName
        name="General English 20"
        courseType="general_english"
        locale="ar"
      />,
    );
    expect(html.indexOf(AR_TYPE)).toBeGreaterThanOrEqual(0);
    expect(html).toContain(ENGLISH);
    expect(html.indexOf(AR_TYPE)).toBeLessThan(html.indexOf(ENGLISH));
  });

  it("draws only the English title when the list is already under the Arabic type heading", () => {
    const html = renderToStaticMarkup(
      <CourseName
        name="General English 20"
        courseType="general_english"
        locale="ar"
        typeShown
      />,
    );
    expect(html).toContain(ENGLISH);
    expect(html).not.toContain(AR_TYPE);
  });
});

describe("course cards and rows in Arabic (IMP-028)", () => {
  it("a course card's heading leads with the Arabic type and carries the English title as a second line; the type badge is not repeated", () => {
    const html = renderToStaticMarkup(
      <CourseCard course={named()} locale="ar" showType />,
    );
    const heading = html.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)![1]!;
    expect(heading).toContain(AR_TYPE);
    expect(heading).toContain(ENGLISH);
    expect(html.split(AR_TYPE)).toHaveLength(2);
  });

  it("an English course card is unchanged", () => {
    const html = renderToStaticMarkup(
      <CourseCard course={named()} locale="en" showType />,
    );
    const heading = html.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)![1]!;
    expect(heading).toBe("<bdi>General English 20</bdi>");
    expect(html).toContain("General English");
  });

  it("the course picker's rows sit under the Arabic type heading and show the English title in an isolate", () => {
    const html = renderToStaticMarkup(
      <ChooseCourse
        schoolSlug="a-school"
        courses={[
          named(),
          course({ name: "IELTS 25", courseType: "ielts_preparation" }),
        ]}
        locale="ar"
      />,
    );
    expect(html).toContain(AR_TYPE);
    expect(html).toContain('<bdi dir="ltr" lang="en">IELTS 25</bdi>');
    expect(html.split(AR_TYPE)).toHaveLength(2);
  });
});
