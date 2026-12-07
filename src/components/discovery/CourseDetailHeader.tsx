import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { FactList, type Fact } from "@/components/ui/fact-list";
import { Heading } from "@/components/ui/heading";
import { courseTierRange, PriceLine } from "@/components/school/PriceLine";
import { formatMoney } from "@/lib/format-money";
import { direction, type Locale } from "@/lib/locale";
import type {
  CourseDetailResult,
  CourseSummary,
} from "@/server/services/school-search.types";

import { accreditationList } from "./accreditation-list";
import { courseTypeLabel } from "./catalog-labels";
import { CourseName } from "./CourseName";
import { courseFacts } from "./CourseCard";
import { COURSE_COPY } from "./course-copy";
import { MetaLine } from "./meta-line";
import { PriceNote } from "./PriceNote";
import { SaveSchoolButton } from "./SaveSchoolButton";
import { localisedName } from "./school-facts";
import { SCHOOL_COPY } from "./school-copy";
import type { SchoolDetailSave } from "./SchoolDetailHeader";
import { DISCOVERY_COPY } from "./search-copy";

/**
 * Columns from `lg`: four or five facts sit in one row, and six break into two
 * even rows of three rather than a row of five with one fact alone beneath it.
 */
const FACT_COLUMNS = (count: number): 3 | 4 | 5 =>
  count === 5 ? 5 : count === 4 ? 4 : 3;

export interface CourseDetailHeaderProps {
  course: CourseSummary;
  school: CourseDetailResult["school"];
  locale?: Locale;
  /** What the header needs to draw the school's save button; omit it to draw none. */
  save?: SchoolDetailSave;
}

/**
 * The top of a course's page: an ink band with the breadcrumb, the course
 * type, the name, the school it belongs to and where it is, the save button for
 * that school, and under a hairline the structured facts (price with its unit,
 * lessons, length, level, ages, enrolment fee).
 *
 * The price is the course's own, in its own currency, per its own unit; the
 * enrolment fee is its own line, paid once. Accreditations are the school's
 * claims and are worded that way, as plain text, never a badge or a tick.
 */
export function CourseDetailHeader({
  course,
  school,
  locale = "en",
  save,
}: CourseDetailHeaderProps) {
  const copy = COURSE_COPY[locale];
  const schoolCopy = SCHOOL_COPY[locale];
  const card = DISCOVERY_COPY[locale].card;
  const isAr = locale === "ar";
  const cityName = localisedName(
    locale,
    school.city.nameEn,
    school.city.nameAr,
  );
  const countryName = localisedName(
    locale,
    school.country.nameEn,
    school.country.nameAr,
  );

  const trail: BreadcrumbItem[] = [
    { label: schoolCopy.breadcrumbRoot, href: "/schools" },
    ...(countryName
      ? [
          {
            label: countryName,
            href: `/schools?country=${encodeURIComponent(school.country.code)}`,
          },
        ]
      : []),
    ...(cityName
      ? [
          {
            label: cityName,
            href: `/schools?country=${encodeURIComponent(school.country.code)}&city=${encodeURIComponent(school.city.slug)}`,
          },
        ]
      : []),
    { label: school.name, href: `/schools/${school.slug}` },
    { label: course.name },
  ];

  const facts: Fact[] = [
    {
      label: copy.facts.price,
      wide: true,
      value: (
        <>
          <PriceLine
            amountMinor={course.priceAmountMinor}
            currency={course.priceCurrency}
            unit={course.priceUnit}
            basis={course.priceBasis}
            tierRange={courseTierRange(course.priceTiers)}
            promo={course.promo}
            checkedOn={course.priceCheckedOn}
            locale={locale}
            tone="band"
          />
          <PriceNote
            note={course.priceNote}
            locale={locale}
            variant="band"
            // Above Apply the note is shown once: from lg the apply card carries it.
            className="mt-3 max-w-prose lg:hidden"
          />
        </>
      ),
    },
    ...courseFacts(course, locale),
    {
      label: copy.facts.enrolmentFee,
      value: !course.enrolmentFeePublished ? (
        <span className="text-band-muted">
          {copy.facts.enrolmentFeeNotPublished}
        </span>
      ) : course.enrolmentFeeMinor > 0 ? (
        <>
          {formatMoney(course.enrolmentFeeMinor, course.priceCurrency, locale)}{" "}
          <span className="text-band-muted text-sm font-normal">
            {copy.facts.oneOff}
          </span>
        </>
      ) : (
        <span className="text-band-muted">{copy.facts.noEnrolmentFee}</span>
      ),
    },
  ];

  return (
    <header
      dir={direction(locale)}
      lang={locale}
      className="bg-band bg-grad-hero text-band-ink"
    >
      <Container className="py-6 sm:py-8">
        <Breadcrumbs items={trail} locale={locale} tone="band" />

        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {/* In Arabic the heading's main line is this label (IMP-028). */}
            {!isAr && (
              <Badge className="mb-3">
                {courseTypeLabel(course.courseType, isAr)}
              </Badge>
            )}
            <Heading level={1} size="h1" className="max-w-3xl">
              <CourseName
                name={course.name}
                courseType={course.courseType}
                locale={locale}
                tone="band"
              />
            </Heading>
            <MetaLine
              tone="band"
              className="mt-2"
              items={[
                <span key="school">
                  {copy.atSchool}{" "}
                  <Link
                    href={`/schools/${school.slug}`}
                    className="text-band-ink inline-flex min-h-6 items-center font-medium underline decoration-1 underline-offset-4 hover:decoration-2 pointer-coarse:min-h-11"
                  >
                    <bdi>{school.name}</bdi>
                  </Link>
                </span>,
                cityName,
                countryName,
              ]}
            />
            {school.accreditations.length > 0 && (
              // The school's own claims, as plain text: never a badge or a
              // tick, which would say the platform checked them.
              <p className="text-band-muted mt-3 max-w-3xl text-sm">
                {card.reported}{" "}
                <span className="text-band-ink">
                  {accreditationList(school.accreditations, locale)}
                </span>
              </p>
            )}
          </div>

          {save && (
            <div className="shrink-0">
              <SaveSchoolButton
                schoolId={school.id}
                schoolName={school.name}
                signedIn={save.signedIn}
                initiallySaved={save.saved}
                shortlistItemIds={save.itemIds}
                returnTo={save.returnTo}
                locale={locale}
                onBand
              />
            </div>
          )}
        </div>

        <div className="border-band-line mt-6 border-t pt-6">
          <FactList
            items={facts}
            tone="band"
            columns={FACT_COLUMNS(facts.length)}
          />
        </div>
      </Container>
    </header>
  );
}
