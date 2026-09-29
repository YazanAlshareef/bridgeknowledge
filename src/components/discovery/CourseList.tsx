import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import { direction, type Locale } from "@/lib/locale";
import type { CourseSummary } from "@/server/services/school-search.types";

import { courseTypeLabel, priceUnitLabel } from "./catalog-labels";

export interface CourseListProps {
  courses: CourseSummary[];
  locale?: Locale;
  onSelectCourse?: (courseId: string) => void;
  selectedCourseId?: string;
}

/** The published courses at one school, each with duration, level and price. */
export function CourseList({
  courses,
  locale = "en",
  onSelectCourse,
  selectedCourseId,
}: CourseListProps) {
  const isAr = locale === "ar";

  if (courses.length === 0) {
    return (
      <div
        dir={direction(locale)}
        lang={locale}
        className="border-border-subtle bg-surface-muted rounded-token-lg text-ink-muted p-6 text-center text-sm"
      >
        {isAr
          ? "ما فيه دورات مدرجة لهذا المعهد حاليًا."
          : "No courses currently listed."}
      </div>
    );
  }

  return (
    <div dir={direction(locale)} lang={locale} className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-ink text-base font-semibold">
          {isAr ? "الدورات المتاحة" : "Available courses"}
        </h3>
        <span className="text-ink-muted text-sm tabular-nums">
          {courses.length}
        </span>
      </div>

      <ul className="grid grid-cols-1 gap-4">
        {courses.map((course) => {
          const isSelected = selectedCourseId === course.id;

          return (
            <li key={course.id}>
              <article
                className={cn(
                  "rounded-token-lg border p-5 transition-colors",
                  isSelected
                    ? "border-primary bg-primary-subtle"
                    : "border-border-subtle bg-surface-raised",
                )}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="flex-1">
                    <div className="text-ink-muted flex flex-wrap items-center gap-x-2 text-sm">
                      <span className="text-primary font-medium">
                        {courseTypeLabel(course.courseType, isAr)}
                      </span>
                      {course.lessonsPerWeek !== null && (
                        <>
                          <span aria-hidden="true" className="opacity-50">
                            ·
                          </span>
                          <span className="tabular-nums">
                            {isAr
                              ? `${course.lessonsPerWeek} درس/أسبوعياً`
                              : `${course.lessonsPerWeek} lessons/wk`}
                          </span>
                        </>
                      )}
                      {course.minAge !== null && (
                        <>
                          <span aria-hidden="true" className="opacity-50">
                            ·
                          </span>
                          <span>
                            {isAr
                              ? `العمر: ${course.minAge}${course.maxAge ? `-${course.maxAge}` : "+"}`
                              : `Age ${course.minAge}${course.maxAge ? `–${course.maxAge}` : "+"}`}
                          </span>
                        </>
                      )}
                    </div>

                    <h4 className="text-ink mt-1 text-base font-semibold">
                      {course.name}
                    </h4>

                    {course.description && (
                      <p className="text-ink-muted mt-2 text-sm leading-relaxed">
                        <bdi>{course.description}</bdi>
                      </p>
                    )}

                    <dl className="text-ink-muted mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      <div>
                        <dt className="inline">
                          {isAr ? "المدة: " : "Duration: "}
                        </dt>
                        <dd className="text-ink inline font-medium tabular-nums">
                          {course.maxWeeks
                            ? isAr
                              ? `${course.minWeeks}-${course.maxWeeks} أسبوعاً`
                              : `${course.minWeeks}–${course.maxWeeks} weeks`
                            : isAr
                              ? `${course.minWeeks}+ أسبوعاً`
                              : `${course.minWeeks}+ weeks`}
                        </dd>
                      </div>
                      {course.minEnglishLevel && (
                        <div>
                          <dt className="inline">
                            {isAr ? "المستوى: " : "Level: "}
                          </dt>
                          <dd className="text-ink inline font-medium">
                            {course.minEnglishLevel}
                          </dd>
                        </div>
                      )}
                      {course.enrolmentFeeMinor > 0 && (
                        <div>
                          <dt className="inline">
                            {isAr ? "رسوم التسجيل: " : "Enrolment fee: "}
                          </dt>
                          <dd className="text-ink inline font-medium tabular-nums">
                            {formatMoney(
                              course.enrolmentFeeMinor,
                              course.priceCurrency,
                              locale,
                            )}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>

                  <div className="border-border-subtle flex flex-row items-center justify-between border-t pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                    <div className="text-start sm:text-end">
                      <span className="text-ink-muted block text-sm">
                        {isAr ? "الرسوم" : "Tuition"}
                      </span>
                      <p className="text-ink text-base font-bold tabular-nums">
                        {formatMoney(
                          course.priceAmountMinor,
                          course.priceCurrency,
                          locale,
                        )}
                      </p>
                      <span className="text-ink-muted block text-sm">
                        {priceUnitLabel(course.priceUnit, isAr)}
                      </span>
                    </div>

                    {onSelectCourse && (
                      <button
                        type="button"
                        onClick={() => onSelectCourse(course.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          "rounded-token mt-3 px-4 py-2 text-sm font-medium transition-colors",
                          isSelected
                            ? "bg-primary text-ink-inverted"
                            : "border-border-subtle bg-surface-raised text-ink hover:bg-surface-muted border",
                        )}
                      >
                        {isSelected
                          ? isAr
                            ? "مختارة"
                            : "Selected"
                          : isAr
                            ? "اختيار هذه الدورة"
                            : "Select course"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
