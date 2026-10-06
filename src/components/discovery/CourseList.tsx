import { direction, type Locale } from "@/lib/locale";
import type { CourseSummary } from "@/server/services/school-search.types";

import { courseTypeLabel } from "./catalog-labels";
import { CourseCard } from "./CourseCard";
import { SCHOOL_COPY } from "./school-copy";
import { groupCourses } from "./school-sections";

export interface CourseListProps {
  courses: CourseSummary[];
  locale?: Locale;
  /** Offer "Select" on each card. Needs an `ApplySelectionProvider`. */
  selectable?: boolean;
  /** Where a course's own page is, once it has one (W6). */
  courseHref?: (course: CourseSummary) => string | undefined;
}

/**
 * The published courses at one school. Up to six sit in one list; more are
 * grouped under their course type, so a family looking for exam preparation
 * does not read past every general course. The page supplies the section and
 * its heading (`h2`); the cards are `h3`, or `h4` under a group's `h3`.
 */
export function CourseList({
  courses,
  locale = "en",
  selectable = false,
  courseHref,
}: CourseListProps) {
  const copy = SCHOOL_COPY[locale].courses;

  if (courses.length === 0) {
    return (
      <p
        dir={direction(locale)}
        lang={locale}
        className="bg-surface-sunken text-ink-muted rounded-card p-6 text-sm"
      >
        {copy.empty}
      </p>
    );
  }

  const groups = groupCourses(courses);

  return (
    <div dir={direction(locale)} lang={locale} className="space-y-8">
      {groups.map((group) => (
        <div key={group.type ?? "all"}>
          {group.type !== null && (
            <h3 className="text-h3 mb-4 font-semibold rtl:tracking-normal">
              {copy.group(
                courseTypeLabel(group.type, locale === "ar"),
                group.courses.length,
              )}
            </h3>
          )}
          <ul className="grid grid-cols-1 gap-4">
            {group.courses.map((course) => (
              <li key={course.id} className="min-w-0">
                <CourseCard
                  course={course}
                  locale={locale}
                  selectable={selectable}
                  courseHref={courseHref?.(course)}
                  headingLevel={group.type === null ? 3 : 4}
                  showType={group.type === null}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
