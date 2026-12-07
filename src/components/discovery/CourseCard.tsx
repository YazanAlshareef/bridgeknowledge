import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FactList, type Fact } from "@/components/ui/fact-list";
import { Icon } from "@/components/ui/icon";
import { Heading, type HeadingLevel } from "@/components/ui/heading";
import { courseTierRange, PriceLine } from "@/components/school/PriceLine";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import { direction, type Locale } from "@/lib/locale";
import type { CourseSummary } from "@/server/services/school-search.types";

import { courseTypeLabel } from "./catalog-labels";
import { CourseName } from "./CourseName";
import { PriceNote } from "./PriceNote";
import { SCHOOL_COPY } from "./school-copy";
import { DISCOVERY_COPY } from "./search-copy";

export interface CourseCardProps {
  course: CourseSummary;
  locale?: Locale;
  /** The course's own page, where the quote and the application are. */
  courseHref?: string;
  /** Show the course-type badge. Off under a group already named for it. */
  showType?: boolean;
  /** The card's heading level: 3 in a plain list, 4 under a group's heading. */
  headingLevel?: Extract<HeadingLevel, 3 | 4>;
  className?: string;
}

/**
 * The facts of a course, as the card and any other view of it word them. A
 * limit the course leaves unset is "All levels" or omitted, never "null".
 */
export function courseFacts(course: CourseSummary, locale: Locale): Fact[] {
  const card = DISCOVERY_COPY[locale].card;
  const copy = SCHOOL_COPY[locale].courses;
  return [
    ...(course.lessonsPerWeek !== null
      ? [{ label: copy.lessons, value: String(course.lessonsPerWeek) }]
      : []),
    { label: copy.length, value: card.weeks(course.minWeeks, course.maxWeeks) },
    { label: copy.level, value: course.minEnglishLevel ?? card.allLevels },
    ...(course.minAge !== null || course.maxAge !== null
      ? [
          {
            label: copy.ages,
            value: card.ageRange(course.minAge, course.maxAge),
          },
        ]
      : []),
  ];
}

/**
 * One published course: its type, name, facts, price and the way on.
 *
 * The price is the course's own, in its own currency and per its own unit
 * (a week, or the whole course). The enrolment fee is a separate line and is
 * paid once; it is never folded into the weekly price. Server-rendered: the way
 * on is a link to the course's own page, where the weeks, the quote and the
 * application are.
 */
export function CourseCard({
  course,
  locale = "en",
  courseHref,
  showType = true,
  headingLevel = 3,
  className,
}: CourseCardProps) {
  const isAr = locale === "ar";
  const copy = SCHOOL_COPY[locale].courses;

  return (
    <Card
      as="article"
      dir={direction(locale)}
      lang={locale}
      className={cn("bk-cue-host flex min-w-0 flex-col gap-4 p-5", className)}
    >
      <div>
        {/* On an Arabic page the heading's main line is the type label, so a
            badge saying it again is left out (IMP-028). */}
        {showType && !isAr && (
          <Badge className="mb-2">
            {courseTypeLabel(course.courseType, isAr)}
          </Badge>
        )}
        <Heading level={headingLevel} size="h3" className="font-semibold">
          <CourseName
            name={course.name}
            courseType={course.courseType}
            locale={locale}
          />
        </Heading>
        {course.description && (
          <p className="text-ink-muted mt-2 text-sm leading-relaxed">
            <bdi>{course.description}</bdi>
          </p>
        )}
      </div>

      <FactList
        items={courseFacts(course, locale)}
        columns={4}
        className="sm:grid-cols-4 [&_dd]:text-base [&_dd]:font-medium"
      />

      <div className="border-line mt-auto flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t pt-4">
        <div>
          <p>
            <PriceLine
              amountMinor={course.priceAmountMinor}
              currency={course.priceCurrency}
              unit={course.priceUnit}
              basis={course.priceBasis}
              tierRange={courseTierRange(course.priceTiers)}
              promo={course.promo}
              checkedOn={course.priceCheckedOn}
              locale={locale}
              className="text-xl"
            />
          </p>
          <PriceNote
            note={course.priceNote}
            locale={locale}
            variant="card"
            className="mt-1 max-w-prose"
          />
          {!course.enrolmentFeePublished && (
            <p className="text-ink-muted mt-1 text-sm">
              {copy.enrolmentFeeNotPublished}
            </p>
          )}
          {course.enrolmentFeePublished && course.enrolmentFeeMinor > 0 && (
            <p className="text-ink-muted mt-1 text-sm tabular-nums">
              {copy.enrolmentFee(
                formatMoney(
                  course.enrolmentFeeMinor,
                  course.priceCurrency,
                  locale,
                ),
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {courseHref && (
            <Link
              href={courseHref}
              className={buttonClassName("secondary", "gap-2")}
              aria-label={`${copy.view}: ${course.name}`}
            >
              {copy.view}
              {/* Always there; it moves a little when the card is hovered or
                  its button has keyboard focus (globals.css). */}
              <Icon name="arrow-right" size={16} className="bk-nudge" />
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}
