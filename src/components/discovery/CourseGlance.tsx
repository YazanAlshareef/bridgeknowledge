import { FactList } from "@/components/ui/fact-list";
import type { Locale } from "@/lib/locale";
import type { CourseSummary } from "@/server/services/school-search.types";

import { courseFacts } from "./CourseCard";
import { PriceNote } from "./PriceNote";
import { intakeRows } from "./requirements";
import { SchoolProse } from "./SchoolProse";
import { SCHOOL_EXTRA_COPY } from "./school-extra-copy";

/**
 * The left of a course page when the course has no description of its own: the
 * school's summary, the course facts, the start dates or intake note, and the
 * school's price note. Without it the two thirds beside the Apply card were
 * empty (Q9). Every part is what the catalogue already holds; nothing is added.
 */
export function CourseGlance({
  course,
  schoolSummary,
  schoolSummaryAr,
  locale,
}: {
  course: CourseSummary;
  schoolSummary: string | null | undefined;
  schoolSummaryAr: string | null | undefined;
  locale: Locale;
}) {
  const copy = SCHOOL_EXTRA_COPY[locale].requirements;
  const dates = intakeRows([course])[0]?.dates ?? [];
  const format = new Intl.DateTimeFormat(
    locale === "ar" ? "ar-u-nu-latn-ca-gregory" : "en-GB",
    { dateStyle: "long", timeZone: "UTC" },
  );
  const intake =
    dates.length > 0
      ? dates
          .map((d) => format.format(new Date(d)))
          .join(locale === "ar" ? "، " : ", ")
      : null;
  const facts = [
    ...courseFacts(course, locale),
    ...(intake ? [{ label: copy.startDatesHeading, value: intake }] : []),
  ];

  return (
    <div className="max-w-prose space-y-5">
      <SchoolProse
        en={schoolSummary}
        ar={schoolSummaryAr}
        locale={locale}
        className="text-ink text-lg leading-relaxed"
      />
      <FactList items={facts} columns={3} />
      {course.intakeNote?.trim() && (
        <p className="text-ink-muted text-sm">
          <span className="font-medium">{copy.startDatesHeading}: </span>
          <bdi>{course.intakeNote}</bdi>
        </p>
      )}
      <PriceNote
        note={course.priceNote}
        locale={locale}
        className="hidden lg:block"
      />
    </div>
  );
}
