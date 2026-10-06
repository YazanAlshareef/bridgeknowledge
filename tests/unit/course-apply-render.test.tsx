import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CourseApply } from "@/components/discovery/CourseApply";
import { QuoteSummary } from "@/components/discovery/QuoteSummary";
import { COURSE_COPY } from "@/components/discovery/course-copy";
import { quoteForInput } from "@/components/discovery/course-page";
import {
  applicationErrorMessage,
  SCHOOL_COPY,
} from "@/components/discovery/school-copy";

import { accommodation, course } from "./school-page-fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const weekly = course({
  id: "course-1",
  slug: "general-20",
  name: "General English 20",
  priceAmountMinor: 24000,
  priceCurrency: "GBP",
  enrolmentFeeMinor: 6000,
  minWeeks: 2,
  maxWeeks: 24,
});

function quoteOf(c: typeof weekly, weeks: string) {
  const result = quoteForInput(c, weeks);
  if (!result.ok) throw new Error("expected a quote");
  return result.quote;
}

/** The digits of a rendered amount, however the locale drew them. */
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe("QuoteSummary", () => {
  it("shows tuition, the fee once, and the total", () => {
    const html = renderToStaticMarkup(
      <QuoteSummary
        course={weekly}
        quote={quoteOf(weekly, "4")}
        accommodation={null}
        locale="en"
      />,
    );
    expect(text(html)).toContain("£240.00 × 4 weeks");
    expect(text(html)).toContain("£960.00");
    expect(text(html)).toContain("Enrolment fee, paid once");
    expect(text(html)).toContain("£60.00");
    expect(text(html)).toContain("Total for 4 weeks");
    expect(text(html)).toContain("£1,020.00");
  });

  it("announces the total politely, on the total only", () => {
    const html = renderToStaticMarkup(
      <QuoteSummary
        course={weekly}
        quote={quoteOf(weekly, "4")}
        accommodation={null}
        locale="en"
      />,
    );
    const live = html.match(/aria-live="polite"[^>]*>([\s\S]*?)<\/p>/);
    expect(live?.[1]).toContain("£1,020.00");
    expect(live?.[1]).not.toContain("£960.00");
    expect(html).toContain("tabular-nums");
  });

  it("never adds accommodation to the total, and says so beside it", () => {
    const stay = accommodation({
      name: "Homestay, half board",
      priceAmountMinor: 19000,
      priceUnit: "per_week",
    });
    const without = renderToStaticMarkup(
      <QuoteSummary
        course={weekly}
        quote={quoteOf(weekly, "4")}
        accommodation={null}
        locale="en"
      />,
    );
    const withStay = renderToStaticMarkup(
      <QuoteSummary
        course={weekly}
        quote={quoteOf(weekly, "4")}
        accommodation={stay}
        locale="en"
      />,
    );
    // The total line is the same with or without a stay.
    expect(text(withStay)).toContain("£1,020.00");
    expect(text(withStay)).not.toContain("£1,210.00");
    expect(text(withStay)).not.toContain("£1,780.00");
    expect(text(withStay)).toContain("Accommodation, not in this quote");
    expect(text(withStay)).toContain("£190.00");
    expect(text(withStay)).toContain("Paid to the school");
    // And the block is absent when none is chosen.
    expect(text(without)).not.toContain("Accommodation, not in this quote");
    // The live total region holds the course total only.
    const live = withStay.match(/aria-live="polite"[^>]*>([\s\S]*?)<\/p>/);
    expect(live?.[1]).not.toContain("£190.00");
  });

  it("keeps accommodation in its own currency, never summed or converted", () => {
    const html = renderToStaticMarkup(
      <QuoteSummary
        course={weekly}
        quote={quoteOf(weekly, "4")}
        accommodation={accommodation({
          priceAmountMinor: 90000,
          priceCurrency: "SAR",
          priceUnit: "per_week",
        })}
        locale="en"
      />,
    );
    expect(text(html)).toContain("£1,020.00");
    expect(html).toMatch(/SAR|ر\.س/);
    expect(text(html)).toContain("900.00");
  });

  it("formats three-decimal and no-decimal currencies by their own exponent", () => {
    const kwd = course({
      priceAmountMinor: 250000,
      priceCurrency: "KWD",
      enrolmentFeeMinor: 15500,
      minWeeks: 1,
      maxWeeks: 12,
    });
    const jpy = course({
      priceAmountMinor: 15000,
      priceCurrency: "JPY",
      enrolmentFeeMinor: 10000,
      minWeeks: 1,
      maxWeeks: 12,
    });
    const kwdHtml = text(
      renderToStaticMarkup(
        <QuoteSummary
          course={kwd}
          quote={quoteOf(kwd, "4")}
          accommodation={null}
          locale="en"
        />,
      ),
    );
    expect(kwdHtml).toContain("1,015.500");
    const jpyHtml = text(
      renderToStaticMarkup(
        <QuoteSummary
          course={jpy}
          quote={quoteOf(jpy, "3")}
          accommodation={null}
          locale="en"
        />,
      ),
    );
    expect(jpyHtml).toContain("55,000");
    expect(jpyHtml).not.toContain("550.00");
  });

  it("leaves the fee line out when there is no fee", () => {
    const free = course({ ...weekly, enrolmentFeeMinor: 0 });
    const html = text(
      renderToStaticMarkup(
        <QuoteSummary
          course={free}
          quote={quoteOf(free, "4")}
          accommodation={null}
          locale="en"
        />,
      ),
    );
    expect(html).not.toContain("Enrolment fee");
    expect(html).toContain("£960.00");
  });

  it("says the price is for the whole course when it is per course", () => {
    const pkg = course({
      priceUnit: "per_course",
      priceAmountMinor: 90000,
      enrolmentFeeMinor: 0,
      minWeeks: 4,
      maxWeeks: 4,
    });
    const html = text(
      renderToStaticMarkup(
        <QuoteSummary
          course={pkg}
          quote={quoteOf(pkg, "4")}
          accommodation={null}
          locale="en"
        />,
      ),
    );
    expect(html).toContain("Course price, for the whole course");
    expect(html).not.toContain("×");
    expect(html).toContain("£900.00");
  });

  it("asks for the weeks instead of quoting when there is no quote", () => {
    const html = text(
      renderToStaticMarkup(
        <QuoteSummary
          course={weekly}
          quote={null}
          accommodation={null}
          locale="en"
        />,
      ),
    );
    expect(html).toContain(COURSE_COPY.en.quote.noQuote);
    expect(html).not.toContain("£");
  });

  it("is Arabic throughout in Arabic, with the accommodation note", () => {
    const html = renderToStaticMarkup(
      <QuoteSummary
        course={weekly}
        quote={quoteOf(weekly, "4")}
        accommodation={accommodation()}
        locale="ar"
      />,
    );
    expect(text(html)).toContain(COURSE_COPY.ar.quote.accommodationHeading);
    expect(text(html)).toContain(COURSE_COPY.ar.quote.accommodationNote);
    expect(text(html)).toContain(COURSE_COPY.ar.quote.total.slice(0, 3));
    expect(html).toContain('dir="rtl"');
  });
});

describe("applicationErrorMessage with the course's weeks", () => {
  it("names the allowed weeks in Arabic for a validation failure, never the server's English", () => {
    const message = applicationErrorMessage(
      "ar",
      { code: "validation_failed", message: "This course runs 2 to 24 weeks" },
      { weeks: { min: 2, max: 24 } },
    );
    expect(message).toMatch(/[؀-ۿ]/);
    expect(message).toContain("2");
    expect(message).toContain("24");
    expect(message).not.toContain("This course");
  });

  it("is the same generic Arabic validation text without that context", () => {
    expect(applicationErrorMessage("ar", { code: "validation_failed" })).toBe(
      SCHOOL_COPY.ar.errors.validation,
    );
  });

  it("keeps the server's own English message for forbidden and validation", () => {
    expect(
      applicationErrorMessage(
        "en",
        {
          code: "validation_failed",
          message: "This course runs 2 to 24 weeks",
        },
        { weeks: { min: 2, max: 24 } },
      ),
    ).toBe("This course runs 2 to 24 weeks");
  });

  it("maps every code to a localised sentence in both languages", () => {
    for (const locale of ["en", "ar"] as const) {
      const copy = SCHOOL_COPY[locale].errors;
      expect(applicationErrorMessage(locale, { code: "unauthenticated" })).toBe(
        copy.unauthenticated,
      );
      expect(applicationErrorMessage(locale, { code: "rate_limited" })).toBe(
        copy.rateLimited,
      );
      expect(applicationErrorMessage(locale, { code: "not_found" })).toBe(
        copy.notFound,
      );
      expect(applicationErrorMessage(locale, { code: "internal" })).toBe(
        copy.generic,
      );
      expect(applicationErrorMessage(locale, undefined)).toBe(copy.generic);
    }
    expect(SCHOOL_COPY.ar.errors.forbidden).toMatch(/[؀-ۿ]/);
  });
});

describe("CourseApply, as the server draws it", () => {
  const base = {
    course: weekly,
    schoolSlug: "a-school",
    accommodations: [accommodation({ id: "a1", name: "Homestay" })],
    linkedStudents: [],
    initial: { weeks: "", accommodationId: "", open: false },
  };

  it("offers a sign-in link that carries the choice and reopens the sheet", () => {
    const html = renderToStaticMarkup(
      <CourseApply
        {...base}
        viewer="anonymous"
        locale="en"
        initial={{ weeks: "6", accommodationId: "a1", open: false }}
      />,
    );
    const href = decodeURIComponent(
      html.match(/href="(\/login\?next=[^"]+)"/)?.[1] ?? "",
    );
    expect(href).toContain(
      "/login?next=/schools/a-school/courses/general-20?weeks=6&accommodation=a1&apply=1",
    );
    expect(text(html)).toContain("Sign in to apply");
    expect(html).not.toContain("Start application");
  });

  it("starts on the course's shortest length and shows that quote", () => {
    const html = text(
      renderToStaticMarkup(
        <CourseApply {...base} viewer="applicant" locale="en" />,
      ),
    );
    // 2 weeks x 240.00 + 60.00
    expect(html).toContain("£540.00");
    expect(html).toContain("Start application");
  });

  it("opens on the weeks that came back from signing in", () => {
    const html = text(
      renderToStaticMarkup(
        <CourseApply
          {...base}
          viewer="applicant"
          locale="en"
          initial={{ weeks: "10", accommodationId: "", open: false }}
        />,
      ),
    );
    expect(html).toContain("£2,460.00");
  });

  it("explains instead of offering a button the server would refuse", () => {
    const other = text(
      renderToStaticMarkup(
        <CourseApply {...base} viewer="other" locale="en" />,
      ),
    );
    expect(other).toContain(SCHOOL_COPY.en.apply.otherRole);
    expect(other).not.toContain("Start application");

    const agent = text(
      renderToStaticMarkup(
        <CourseApply {...base} viewer="agent" locale="en" />,
      ),
    );
    expect(agent).toContain(SCHOOL_COPY.en.apply.agentNoStudents);
  });

  it("lets a parent choose a linked child, and an agent only a linked student", () => {
    const students = [{ id: "s1", name: "Sara" }];
    const parent = renderToStaticMarkup(
      <CourseApply
        {...base}
        viewer="applicant"
        linkedStudents={students}
        locale="en"
      />,
    );
    expect(parent).toContain("Applying for");
    expect(parent).toContain("Myself");
    expect(parent).toContain("Sara");

    const agent = renderToStaticMarkup(
      <CourseApply
        {...base}
        viewer="agent"
        linkedStudents={students}
        locale="en"
      />,
    );
    expect(agent).toContain("Sara");
    expect(agent).not.toContain("Myself");
  });

  it("never puts a price in anything it would send", () => {
    const html = renderToStaticMarkup(
      <CourseApply {...base} viewer="applicant" locale="en" />,
    );
    expect(html).not.toMatch(/quotedTotal|priceAmount|name="price/);
  });

  it("marks itself hydrated only once React has taken over", () => {
    const html = renderToStaticMarkup(
      <CourseApply {...base} viewer="applicant" locale="en" />,
    );
    expect(html).toContain('data-hydrated="false"');
  });

  it("draws the phone bar only once scripts are live, for a signed-in visitor", () => {
    // Its button opens the sheet, which needs JavaScript: before that there is
    // nothing to press, and a control that does nothing is worse than none.
    const html = renderToStaticMarkup(
      <CourseApply {...base} viewer="applicant" locale="en" />,
    );
    expect(html).not.toContain("data-action-bar");
  });

  it("gives a signed-out visitor a phone bar with a real sign-in link, to lg", () => {
    const html = renderToStaticMarkup(
      <CourseApply {...base} viewer="anonymous" locale="en" />,
    );
    expect(html).toContain('data-action-bar="tablet"');
    expect(text(html)).toContain("£540.00 total · 2 weeks");
    const bar = html.match(/data-action-bar[\s\S]*?<\/div><\/div>/)?.[0] ?? "";
    expect(bar).toContain('href="/login?next=');
    expect(bar).not.toContain("<button");
  });

  it("draws no bar and no card for a viewer who cannot apply", () => {
    const html = renderToStaticMarkup(
      <CourseApply {...base} viewer="other" locale="en" />,
    );
    expect(html).not.toContain("data-action-bar");
    expect(html).not.toContain("hidden lg:block");
  });

  it("is Arabic and right to left in Arabic", () => {
    const html = renderToStaticMarkup(
      <CourseApply {...base} viewer="applicant" locale="ar" />,
    );
    expect(html).toContain(COURSE_COPY.ar.apply.heading);
    expect(html).toContain('dir="rtl"');
  });
});
