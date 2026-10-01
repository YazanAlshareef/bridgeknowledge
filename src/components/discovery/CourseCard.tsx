import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FactList, type Fact } from "@/components/ui/fact-list";
import { Heading, type HeadingLevel } from "@/components/ui/heading";
import { PriceTag } from "@/components/ui/price-tag";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import { direction, type Locale } from "@/lib/locale";
import type { CourseSummary } from "@/server/services/school-search.types";

import { ApplySelectButton } from "./apply-selection";
import { courseTypeLabel } from "./catalog-labels";
import { priceTagUnit } from "./price-list";
import { SCHOOL_COPY } from "./school-copy";
import { DISCOVERY_COPY } from "./search-copy";

export interface CourseCardProps {
  course: CourseSummary;
  locale?: Locale;
  /** The course's own page (W6). Without it the card offers only "Select". */
  courseHref?: string;
  /**
   * Whether the card can be selected into the application panel. It needs an
   * `ApplySelectionProvider` above it; a card shown anywhere else leaves it off.
   */
  selectable?: boolean;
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
 * paid once; it is never folded into the weekly price. Server-rendered, with
 * one client island, the Select button, which fills in the application panel.
 */
export function CourseCard({
  course,
  locale = "en",
  courseHref,
  selectable = false,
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
      className={cn(
        "flex min-w-0 flex-col gap-4 p-5",
        // The selected card's border follows its own pressed button, with no
        // client state of its own.
        "has-[button[aria-pressed=true]]:border-accent",
        className,
      )}
    >
      <div>
        {showType && (
          <Badge className="mb-2">
            {courseTypeLabel(course.courseType, isAr)}
          </Badge>
        )}
        <Heading level={headingLevel} size="h3" className="font-semibold">
          <bdi>{course.name}</bdi>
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
            <PriceTag
              amountMinor={course.priceAmountMinor}
              currency={course.priceCurrency}
              locale={locale}
              unit={priceTagUnit(course.priceUnit)}
              className="text-xl"
            />
          </p>
          {course.enrolmentFeeMinor > 0 && (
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
              className={buttonClassName("primary")}
              aria-label={`${copy.view}: ${course.name}`}
            >
              {copy.view}
            </Link>
          )}
          {selectable && (
            <ApplySelectButton
              kind="course"
              id={course.id}
              label={copy.select}
              selectedLabel={copy.selected}
              ariaLabel={copy.selectNamed(course.name)}
            />
          )}
        </div>
      </div>
    </Card>
  );
}
