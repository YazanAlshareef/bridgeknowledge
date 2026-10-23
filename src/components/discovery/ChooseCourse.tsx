"use client";

import Link from "next/link";

import { Heading } from "@/components/ui/heading";
import { PriceTag } from "@/components/ui/price-tag";
import { direction, schoolTextLang, type Locale } from "@/lib/locale";
import { localizedHref } from "@/lib/locale-path";
import type { CourseSummary } from "@/server/services/school-search.types";

import { courseTypeLabel } from "./catalog-labels";
import { courseHref } from "./course-page";
import { priceTagUnit } from "./price-list";
import { SCHOOL_COPY } from "./school-copy";
import { groupCourses } from "./school-sections";
import { useHydrated } from "./use-hydrated";

/**
 * The column beside a school's page: its courses by name and price, each a link
 * to the course's own page, where the weeks, the quote and the application are.
 * Nothing here is a form or a total: every price is that course's own, in its
 * own currency and unit, never added to another or converted.
 *
 * Above six courses the list follows the cards' grouping by type. The page
 * scrolls this column inside itself when it is taller than the screen.
 *
 * It is a client component only to mark `data-hydrated`, the signal a test (or
 * a slow connection) uses to know the page's scripts have taken over.
 */
export function ChooseCourse({
  schoolSlug,
  courses,
  locale,
}: {
  schoolSlug: string;
  courses: readonly CourseSummary[];
  locale: Locale;
}) {
  const hydrated = useHydrated();
  if (courses.length === 0) return null;
  const copy = SCHOOL_COPY[locale];
  const isAr = locale === "ar";

  return (
    <section
      id="choose-course"
      data-hydrated={hydrated}
      aria-labelledby="choose-course-heading"
      dir={direction(locale)}
      lang={locale}
      className="border-line bg-surface rounded-card border p-5"
    >
      <Heading level={2} size="h3" id="choose-course-heading">
        {copy.choose.heading}
      </Heading>
      <p className="text-ink-muted mt-1 text-sm">{copy.choose.lead}</p>

      <div className="mt-4 space-y-4">
        {groupCourses(courses).map((group) => (
          <div key={group.type ?? "all"}>
            {group.type !== null && (
              <p className="text-eyebrow text-ink-muted mb-1 rtl:tracking-normal">
                {courseTypeLabel(group.type, isAr)}
              </p>
            )}
            <ul className="divide-line divide-y">
              {group.courses.map((course) => (
                <li key={course.id}>
                  <Link
                    href={localizedHref(
                      courseHref(schoolSlug, course.slug),
                      locale,
                    )}
                    className="hover:bg-surface-sunken rounded-control -mx-2 flex min-h-11 flex-col gap-0.5 px-2 py-2"
                  >
                    <span className="text-ink font-medium">
                      <bdi lang={schoolTextLang(locale)}>{course.name}</bdi>
                    </span>
                    <span className="text-sm">
                      <PriceTag
                        amountMinor={course.priceAmountMinor}
                        currency={course.priceCurrency}
                        locale={locale}
                        unit={priceTagUnit(course.priceUnit)}
                      />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
