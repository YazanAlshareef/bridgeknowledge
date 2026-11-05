import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CourseCard } from "@/components/discovery/CourseCard";
import { CourseDetailHeader } from "@/components/discovery/CourseDetailHeader";
import { QuoteSummary } from "@/components/discovery/QuoteSummary";
import { quoteForInput } from "@/components/discovery/course-page";
import { ToastProvider } from "@/components/ui/toast";
import type { CourseDetailResult } from "@/server/services/school-search.types";

import { course } from "./school-page-fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

/**
 * A fee the school never published is NOT free: stored as 0 with
 * enrolmentFeePublished false, and every surface says "not published".
 */

const school: CourseDetailResult["school"] = {
  id: "s1",
  slug: "a-school",
  name: "A School",
  city: { id: "c1", nameEn: "Dublin", nameAr: "دبلن", slug: "dublin" },
  country: {
    code: "ie",
    nameEn: "Ireland",
    nameAr: "أيرلندا",
    slug: "ireland",
  },
  partnerStatus: "public_information",
  checkedOn: null,
  accreditations: [],
  coverImageUrl: null,
  coverImageAlt: null,
};

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const unknown = course({
  name: "General",
  priceCurrency: "EUR",
  minWeeks: 1,
  maxWeeks: null,
  enrolmentFeeMinor: 0,
  enrolmentFeePublished: false,
});
const free = course({
  name: "General",
  priceCurrency: "EUR",
  minWeeks: 1,
  maxWeeks: null,
  enrolmentFeeMinor: 0,
  enrolmentFeePublished: true,
});

function quoteOf(c: typeof unknown) {
  const result = quoteForInput(c, "4");
  if (!result.ok) throw new Error("expected a quote");
  return result.quote;
}

describe.each([
  ["en", "not published"],
  ["ar", "غير منشورة"],
] as const)("an unpublished enrolment fee in %s", (locale, notPublished) => {
  it("the course card says so", () => {
    const html = text(
      renderToStaticMarkup(<CourseCard course={unknown} locale={locale} />),
    );
    expect(html.toLowerCase()).toContain(notPublished);
  });

  it("the course page header says so, and never 'no fee'", () => {
    const html = text(
      renderToStaticMarkup(
        <CourseDetailHeader course={unknown} school={school} locale={locale} />,
      ),
    );
    expect(html.toLowerCase()).toContain(notPublished);
    expect(html).not.toContain("None listed");
  });

  it("the quote says so, and its total is a guide, not an exact total", () => {
    const quote = quoteOf(unknown);
    expect(quote.indicative).toBe(true);
    const html = text(
      renderToStaticMarkup(
        <ToastProvider locale={locale}>
          <QuoteSummary
            course={unknown}
            quote={quote}
            accommodation={null}
            locale={locale}
          />
        </ToastProvider>,
      ),
    );
    expect(html.toLowerCase()).toContain(notPublished);
  });
});

describe("a genuine 0 fee", () => {
  it("still reads as no fee, never as 'not published'", () => {
    const html = text(
      renderToStaticMarkup(
        <CourseDetailHeader course={free} school={school} locale="en" />,
      ),
    );
    expect(html).toContain("None listed");
    expect(html).not.toContain("not published");
  });

  it("an exact quote on it has no unpublished-fee note and is not indicative", () => {
    const quote = quoteOf(free);
    expect(quote.indicative).toBe(false);
    expect(
      text(
        renderToStaticMarkup(
          <ToastProvider locale="en">
            <QuoteSummary
              course={free}
              quote={quote}
              accommodation={null}
              locale="en"
            />
          </ToastProvider>,
        ),
      ),
    ).not.toContain("not published");
  });
});
