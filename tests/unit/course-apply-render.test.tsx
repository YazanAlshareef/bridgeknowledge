import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { CourseApply } from "@/components/discovery/CourseApply";
import { QuoteSummary, QuoteTotal } from "@/components/discovery/QuoteSummary";
import { COURSE_COPY } from "@/components/discovery/course-copy";
import { quoteForInput } from "@/components/discovery/course-page";
import {
  applicationErrorMessage,
  SCHOOL_COPY,
} from "@/components/discovery/school-copy";

import { accommodation, course } from "./school-page-fixtures";

/**
 * `CourseApply` raises toasts (`useToast`), which throws outside a ToastProvider, as the
 * root layout always supplies one. Only the components that need it are
 * wrapped, so the provider's empty live region never lands in the markup of a
 * test that counts live regions.
 */
const renderWithToasts = (element: ReactElement) =>
  renderToStaticMarkup(<ToastProvider locale="en">{element}</ToastProvider>);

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

describe("QuoteSummary, in the sheet and in right-to-left", () => {
  it("isolates only the money in the tuition line, so the weeks keep their side in Arabic", () => {
    const en = renderToStaticMarkup(
      <QuoteSummary
        course={weekly}
        quote={quoteOf(weekly, "4")}
        accommodation={null}
        locale="en"
      />,
    );
    expect(en).toContain("<bdi>£240.00</bdi> × 4 weeks");
    const ar = renderToStaticMarkup(
      <QuoteSummary
        course={weekly}
        quote={quoteOf(weekly, "9")}
        accommodation={null}
        locale="ar"
      />,
    );
    // The amount alone is isolated; the count and its noun sit outside it.
    expect(ar).toMatch(/<bdi>[^<]*240\.00[^<]*<\/bdi> × 9 أسابيع/);
  });

  it("can leave the total to the sheet's footer, with no second live region", () => {
    const html = renderToStaticMarkup(
      <QuoteSummary
        course={weekly}
        quote={quoteOf(weekly, "4")}
        accommodation={null}
        locale="en"
        showTotal={false}
      />,
    );
    expect(html).not.toContain("aria-live");
    expect(text(html)).not.toContain("Total for 4 weeks");
    expect(text(html)).toContain("£960.00");
  });

  it("QuoteTotal is the one polite live region, on one line", () => {
    const html = renderToStaticMarkup(
      <QuoteTotal
        course={weekly}
        quote={quoteOf(weekly, "4")}
        locale="en"
        noQuote="enter_weeks"
      />,
    );
    expect(html.match(/aria-live="polite"/g)).toHaveLength(1);
    expect(text(html)).toContain("Total for 4 weeks");
    expect(text(html)).toContain("£1,020.00");
    expect(html).toContain("tabular-nums");
  });

  it("tells someone whose weeks are outside the range to choose within it, not to 'enter the weeks'", () => {
    const html = text(
      renderToStaticMarkup(
        <QuoteTotal
          course={weekly}
          quote={null}
          locale="en"
          noQuote="choose_in_range"
        />,
      ),
    );
    expect(html).toContain(COURSE_COPY.en.quote.chooseInRange);
    expect(html).not.toContain(COURSE_COPY.en.quote.noQuote);
    expect(COURSE_COPY.ar.quote.chooseInRange).toMatch(/[\u0600-\u06ff]/);
  });

  it("says a quote is unavailable, not 'enter the weeks', when the weeks were fine", () => {
    const html = text(
      renderToStaticMarkup(
        <QuoteSummary
          course={weekly}
          quote={null}
          accommodation={null}
          locale="en"
          noQuote="unavailable"
        />,
      ),
    );
    expect(html).toContain(COURSE_COPY.en.quote.unavailable);
    expect(html).not.toContain(COURSE_COPY.en.quote.noQuote);
  });
});

describe("applicationErrorMessage, keyed on the reason the server gives", () => {
  const weeksOut = {
    code: "validation_failed",
    message: "This course runs 2 to 24 weeks; 99 is outside that.",
    details: { reason: "weeks_out_of_range", minWeeks: 2, maxWeeks: 24 },
  };

  it("names the allowed weeks in Arabic for a weeks problem, never the server's English", () => {
    const message = applicationErrorMessage("ar", weeksOut);
    expect(message).toMatch(/[؀-ۿ]/);
    expect(message).toContain("2");
    expect(message).toContain("24");
    expect(message).not.toContain("This course");
  });

  it("says weeks are needed for weeks_required, with the same range", () => {
    const message = applicationErrorMessage("ar", {
      code: "validation_failed",
      message: "Choose the number of weeks (2 to 24).",
      details: { reason: "weeks_required", minWeeks: 2, maxWeeks: 24 },
    });
    expect(message).toContain("24");
  });

  it("does NOT call every 422 a weeks problem: an over-large total has its own sentence", () => {
    const overflow = {
      code: "validation_failed",
      message: "That quote is too large to record.",
      details: { reason: "overflow", minWeeks: 2, maxWeeks: 24 },
    };
    // In Arabic, the sentence chosen from the reason, never the weeks range.
    expect(applicationErrorMessage("ar", overflow)).toBe(
      SCHOOL_COPY.ar.errors.tooLarge,
    );
    expect(applicationErrorMessage("ar", overflow)).not.toBe(
      SCHOOL_COPY.ar.errors.weeksRange(2, 24),
    );
    // In English the server's own sentence is shown, and it is not a weeks one.
    expect(applicationErrorMessage("en", overflow)).toBe(overflow.message);
    expect(SCHOOL_COPY.en.errors.tooLarge).not.toMatch(/runs \d/);
  });

  it("uses the generic check-your-choices sentence for a malformed request or no reason", () => {
    for (const details of [{ reason: "invalid_request" }, undefined]) {
      expect(
        applicationErrorMessage("ar", { code: "validation_failed", details }),
      ).toBe(SCHOOL_COPY.ar.errors.validation);
    }
  });

  it("keeps the server's own English sentence for forbidden and validation", () => {
    expect(applicationErrorMessage("en", weeksOut)).toBe(weeksOut.message);
    expect(
      applicationErrorMessage("en", {
        code: "forbidden",
        message: "Choose the student you are applying for.",
      }),
    ).toBe("Choose the student you are applying for.");
  });

  it("says the price changed for a quote conflict, in both languages", () => {
    for (const locale of ["en", "ar"] as const) {
      expect(
        applicationErrorMessage(locale, {
          code: "conflict",
          message: "The price has changed since you last saw it.",
          details: { reason: "quote_changed" },
        }),
      ).toBe(SCHOOL_COPY[locale].errors.priceChanged);
    }
    // Any other conflict is not a price change.
    expect(applicationErrorMessage("en", { code: "conflict" })).toBe(
      SCHOOL_COPY.en.errors.generic,
    );
  });

  it("maps every other code to a localised sentence in both languages", () => {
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

describe("Arabic grammar and register in the course copy", () => {
  it("counts the maximum weeks with the right noun form", () => {
    const range = SCHOOL_COPY.ar.errors.weeksRange;
    // 3 to 10 take the plural, 11 and over the accusative singular.
    expect(range(2, 4)).toContain("4 أسابيع");
    expect(range(2, 10)).toContain("10 أسابيع");
    expect(range(2, 24)).toContain("24 أسبوعًا");
    expect(range(2, 2)).toContain("أسبوعان");
    expect(COURSE_COPY.ar.apply.weeksError(2, 4)).toContain("4");
  });

  it("uses the Gulf demonstrative the school page uses, not the formal one", () => {
    const flat = (copy: unknown) =>
      JSON.stringify(copy, (_k, v) =>
        typeof v === "function" ? String(v) : v,
      );
    expect(flat(COURSE_COPY.ar)).not.toMatch(/هذه/);
    expect(flat(SCHOOL_COPY.ar.errors)).not.toMatch(/هذه/);
  });

  it("names the apply action with one verb from bar to sheet to button", () => {
    expect(COURSE_COPY.ar.apply.applyBar).toMatch(/^قدّم/);
    expect(COURSE_COPY.ar.apply.sheetTitle).toMatch(/^قدّم/);
    expect(SCHOOL_COPY.ar.apply.start).toMatch(/^قدّم/);
    expect(COURSE_COPY.ar.apply.signInToApply).toMatch(/للتقديم$/);
  });

  it("uses the oblique dual after لمدة and after اكتب, never أسبوعان there (UI-1)", () => {
    const copy = COURSE_COPY.ar;
    expect(copy.quote.totalFor(2)).toBe("الإجمالي لمدة أسبوعين");
    expect(copy.quote.totalFor(3)).toBe("الإجمالي لمدة 3 أسابيع");
    expect(copy.quote.totalFor(1)).toBe("الإجمالي لمدة أسبوع واحد");
    expect(copy.apply.weeksError(2, null)).toBe("اكتب أسبوعين أو أكثر.");
    expect(copy.apply.weeksError(2, 2)).toBe("اكتب أسبوعين.");
    expect(copy.apply.weeksError(1, 2)).toContain("من 1 إلى 2");
    // The nominative stays where it is a predicate or a bare count.
    expect(copy.apply.weeksFixed(copy.apply.weeksLabel(2))).toBe(
      "مدة هذي الدورة أسبوعان.",
    );
    expect(copy.apply.weeksLabel(2)).toBe("أسبوعان");
    for (const text of [
      copy.quote.totalFor(2),
      copy.apply.weeksError(2, null),
      copy.apply.weeksError(2, 2),
    ]) {
      expect(text).not.toContain("أسبوعان");
    }
  });

  it("uses the oblique dual after إلى in a weeks range, on every page that writes one", () => {
    expect(SCHOOL_COPY.ar.errors.weeksRange(1, 2)).toContain("إلى أسبوعين");
    expect(SCHOOL_COPY.ar.apply.durationHint(1, 2)).toBe("من 1 إلى أسبوعين");
  });

  it("reads the total first in the bar, not as a translated English line", () => {
    expect(COURSE_COPY.ar.apply.barTotal("£ 540.00", "أسبوعان")).toBe(
      "الإجمالي £ 540.00 · أسبوعان",
    );
  });

  it("has no em dash in any new Arabic string", () => {
    const flat = JSON.stringify(COURSE_COPY.ar, (_k, v) =>
      typeof v === "function" ? String(v) : v,
    );
    expect(flat).not.toContain("—");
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
    const html = renderWithToasts(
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
      renderWithToasts(
        <CourseApply {...base} viewer="applicant" locale="en" />,
      ),
    );
    // 2 weeks x 240.00 + 60.00
    expect(html).toContain("£540.00");
    expect(html).toContain("Start application");
  });

  it("opens on the weeks that came back from signing in", () => {
    const html = text(
      renderWithToasts(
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

  it("shows the price note exactly once at lg for every viewer, with or without a description", () => {
    const NOTE = "Applicants only: apply through the school's portal.";
    const count = (html: string) =>
      (html.match(/Applicants only: apply through/g) ?? []).length;
    const withDescription = {
      ...base,
      course: { ...weekly, priceNote: NOTE, description: "A course." },
    };
    // A description: the page's left column has no note, so the card carries
    // it (apply card for an applicant, explanation card for anyone else).
    expect(
      count(
        renderWithToasts(
          <CourseApply {...withDescription} viewer="applicant" locale="en" />,
        ),
      ),
    ).toBe(1);
    const other = renderWithToasts(
      <CourseApply {...withDescription} viewer="other" locale="en" />,
    );
    expect(count(other)).toBe(1);
    expect(other).toContain("hidden lg:block");
    // No description: CourseGlance already shows the note in the left column
    // at lg, so the card must NOT repeat it (it would show twice).
    const bare = { ...base, course: { ...weekly, priceNote: NOTE } };
    for (const viewer of ["applicant", "other"] as const) {
      expect(
        count(
          renderWithToasts(
            <CourseApply {...bare} viewer={viewer} locale="en" />,
          ),
        ),
        viewer,
      ).toBe(0);
    }
  });

  it("explains instead of offering a button the server would refuse", () => {
    const other = text(
      renderWithToasts(<CourseApply {...base} viewer="other" locale="en" />),
    );
    expect(other).toContain(SCHOOL_COPY.en.apply.otherRole);
    expect(other).not.toContain("Start application");

    const agent = text(
      renderWithToasts(<CourseApply {...base} viewer="agent" locale="en" />),
    );
    expect(agent).toContain(SCHOOL_COPY.en.apply.agentNoStudents);
  });

  it("lets a parent choose a linked child, and an agent only a linked student", () => {
    const students = [{ id: "s1", name: "Sara" }];
    const parent = renderWithToasts(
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

    const agent = renderWithToasts(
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
    const html = renderWithToasts(
      <CourseApply {...base} viewer="applicant" locale="en" />,
    );
    expect(html).not.toMatch(/quotedTotal|priceAmount|name="price/);
  });

  it("marks itself hydrated only once React has taken over", () => {
    const html = renderWithToasts(
      <CourseApply {...base} viewer="applicant" locale="en" />,
    );
    expect(html).toContain('data-hydrated="false"');
  });

  it("draws the phone bar only once scripts are live, for a signed-in visitor", () => {
    // Its button opens the sheet, which needs JavaScript: before that there is
    // nothing to press, and a control that does nothing is worse than none.
    const html = renderWithToasts(
      <CourseApply {...base} viewer="applicant" locale="en" />,
    );
    expect(html).not.toContain("data-action-bar");
  });

  it("gives a signed-out visitor a phone bar with a real sign-in link, to lg", () => {
    const html = renderWithToasts(
      <CourseApply {...base} viewer="anonymous" locale="en" />,
    );
    expect(html).toContain('data-action-bar="tablet"');
    expect(text(html)).toContain("£540.00 total · 2 weeks");
    const bar = html.match(/data-action-bar[\s\S]*?<\/div><\/div>/)?.[0] ?? "";
    expect(bar).toContain('href="/login?next=');
    expect(bar).not.toContain("<button");
  });

  it("keeps the bar's weeks with their separator, so a wrap never leaves a dangling dot", () => {
    for (const locale of ["en", "ar"] as const) {
      const html = renderWithToasts(
        <CourseApply {...base} viewer="anonymous" locale={locale} />,
      );
      const bar =
        html.match(/data-action-bar[\s\S]*?<\/div><\/div>/)?.[0] ?? "";
      expect(bar).toMatch(
        /<span class="[^"]*whitespace-nowrap[^"]*">· [^<]+<\/span>/,
      );
      // The total part is kept whole too.
      expect(bar).toMatch(
        /<span class="[^"]*whitespace-nowrap[^"]*">[^<·]*\d[^<·]*<\/span> <span/,
      );
    }
  });

  it("draws the apply card at its natural height: not sticky, not a scroll container", () => {
    const html = renderWithToasts(
      <CourseApply {...base} viewer="applicant" locale="en" />,
    );
    const card = html.slice(0, html.indexOf('<section id="apply"'));
    expect(card).not.toMatch(/sticky|overflow-y-auto|max-h-/);
  });

  it("draws no bar and no card for a viewer who cannot apply", () => {
    const html = renderWithToasts(
      <CourseApply {...base} viewer="other" locale="en" />,
    );
    expect(html).not.toContain("data-action-bar");
    expect(html).not.toContain("hidden lg:block");
  });

  it("does not call weeks that were fine a weeks error when the total cannot be recorded", () => {
    const dear = course({
      ...weekly,
      priceAmountMinor: 2_000_000_000,
      minWeeks: 1,
      maxWeeks: null,
    });
    const html = renderWithToasts(
      <CourseApply
        {...base}
        course={dear}
        viewer="applicant"
        locale="en"
        initial={{ weeks: "2", accommodationId: "", open: false }}
      />,
    );
    expect(html).not.toContain('aria-invalid="true"');
    expect(text(html)).not.toContain("Enter whole weeks");
    expect(text(html)).toContain(COURSE_COPY.en.quote.unavailable);
  });

  it("offers no application for a course that cannot be quoted at all (priced per night)", () => {
    const nightly = course({ ...weekly, priceUnit: "per_night" });
    const html = renderWithToasts(
      <CourseApply {...base} course={nightly} viewer="applicant" locale="en" />,
    );
    expect(text(html)).toContain(COURSE_COPY.en.quote.unavailable);
    expect(html).not.toContain("Start application");
    expect(html).not.toContain("data-action-bar");
    expect(html).not.toContain("<input");
  });

  it("draws Start application disabled until scripts are live, so nothing looks live and does nothing", () => {
    const html = renderWithToasts(
      <CourseApply {...base} viewer="applicant" locale="en" />,
    );
    expect(html).toMatch(/<button[^>]*disabled[^>]*>[\s\S]*Start application/);
  });

  it("is Arabic and right to left in Arabic", () => {
    const html = renderWithToasts(
      <CourseApply {...base} viewer="applicant" locale="ar" />,
    );
    expect(html).toContain(COURSE_COPY.ar.apply.heading);
    expect(html).toContain('dir="rtl"');
  });
});
