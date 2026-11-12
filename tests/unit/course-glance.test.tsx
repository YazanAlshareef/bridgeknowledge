import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CourseGlance } from "@/components/discovery/CourseGlance";

import { course } from "./school-page-fixtures";

const render = (
  props: Partial<Parameters<typeof CourseGlance>[0]> = {},
  locale: "en" | "ar" = "en",
) =>
  renderToStaticMarkup(
    <CourseGlance
      course={course({
        name: "Pre-sessional English 10 weeks",
        courseType: "pre_sessional",
        lessonsPerWeek: 20,
        minWeeks: 10,
        maxWeeks: 10,
        priceNote: "Only for Liverpool applicants. Fees include materials.",
        intakeNote: "Starts 5 July 2027.",
        intakes: [{ startsOn: "2099-07-05", endsOn: null, placesNote: null }],
      })}
      schoolSummary="A university language centre."
      schoolSummaryAr={null}
      locale={locale}
      {...props}
    />,
  );

describe("CourseGlance: a course page without a description never looks unfinished (Q9)", () => {
  it("shows the school's summary, the course facts, the intake and the note", () => {
    const html = render();
    expect(html).toContain("A university language centre.");
    expect(html).toContain("Lessons a week");
    expect(html).toContain(">20<");
    expect(html).toContain("Starts 5 July 2027.");
    expect(html).toContain("2099");
    expect(html).toContain(
      "Only for Liverpool applicants. Fees include materials.",
    );
  });

  it("works in Arabic with the English summary marked, and with nothing to show", () => {
    expect(render({}, "ar")).toContain("بالإنجليزية فقط");
    const bare = renderToStaticMarkup(
      <CourseGlance
        course={course()}
        schoolSummary={null}
        schoolSummaryAr={null}
        locale="en"
      />,
    );
    // Facts always exist (length, level), so the box is never empty.
    expect(bare).toContain("Course length");
  });
});
