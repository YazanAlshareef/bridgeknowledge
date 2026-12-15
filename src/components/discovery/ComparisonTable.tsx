import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CityCard } from "@/components/ui/city-card";
import { FactList, type Fact } from "@/components/ui/fact-list";
import { direction, type Locale } from "@/lib/locale";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { accreditationList } from "./accreditation-list";
import { courseTypeLabel } from "./catalog-labels";
import { COMPARE_COPY } from "./compare-copy";
import { PriceList } from "./price-list";
import { RemoveSchoolButton } from "./RemoveSchoolButton";
import { localisedName } from "./school-facts";
import { DISCOVERY_COPY } from "./search-copy";

export interface ComparisonTableProps {
  schools: SchoolSearchResult[];
  locale?: Locale;
  /**
   * Draw a remove button on each school (the saved-schools comparison does).
   * It needs the toast provider the site layout mounts.
   */
  removable?: boolean;
  /** The element focus moves to after a school is removed (the page heading). */
  removeFocusId?: string;
}

interface Row {
  key: string;
  label: string;
  /** Short values sit two to a line in a card; long ones take the line. */
  wide: boolean;
  render: (school: SchoolSearchResult) => ReactNode;
  /** True when the school has not published this fact. */
  unpublished?: (school: SchoolSearchResult) => boolean;
}

/**
 * Saved schools side by side.
 *
 * One list of rows drives both layouts, so a card and a table column cannot
 * disagree: from `lg` a table (the first column sticks to the inline-start
 * edge, so labels stay in view if the schools scroll), below `lg` one card per
 * school with the same rows as a `FactList`. Only one is displayed at a time
 * (the other is `display: none`, which also removes it from the accessibility
 * tree). Neither scrolls the page sideways at a phone width: the cards stack,
 * and the table only exists where there is room.
 *
 * Prices are never compared. A school's price row is one line per currency AND
 * unit, each carrying its own, in the order the service gave; there is no
 * "cheapest", no ranking and no sort by amount, because 24000 pence and 90000
 * fils have no common scale. Schools keep the order they were saved in.
 *
 * Accreditations are the school's own claims, in the row's label ("reported by
 * the school") and as plain text, never a badge or a tick.
 */
export function ComparisonTable({
  schools,
  locale = "en",
  removable = true,
  removeFocusId,
}: ComparisonTableProps) {
  if (schools.length === 0) return null;

  const isAr = locale === "ar";
  const copy = COMPARE_COPY[locale];
  const card = DISCOVERY_COPY[locale].card;

  const rows: Row[] = [
    {
      key: "tuition",
      label: copy.tuition,
      wide: true,
      render: (school) => <PriceList prices={school.prices} locale={locale} />,
    },
    {
      key: "lessons",
      label: card.lessons,
      wide: false,
      render: (school) =>
        school.lessonsPerWeek
          ? card.lessonsRange(
              school.lessonsPerWeek.min,
              school.lessonsPerWeek.max,
            )
          : copy.notSpecified,
      unpublished: (school) => !school.lessonsPerWeek,
    },
    {
      key: "length",
      label: card.length,
      wide: false,
      render: (school) =>
        school.weeks
          ? card.weeks(school.weeks.min, school.weeks.max)
          : copy.notSpecified,
      unpublished: (school) => !school.weeks,
    },
    {
      key: "level",
      label: card.entryLevel,
      wide: false,
      // Null is "open to every level" for a school that has courses.
      render: (school) => school.minEntryLevel ?? card.allLevels,
    },
    {
      key: "ages",
      label: card.ages,
      wide: false,
      render: (school) =>
        school.ageRange
          ? card.ageRange(school.ageRange.min, school.ageRange.max)
          : copy.ageNotPublished,
      unpublished: (school) => !school.ageRange,
    },
    {
      key: "types",
      label: card.courseTypes,
      wide: true,
      render: (school) =>
        school.courseTypes.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {school.courseTypes.map((type) => (
              <li key={type}>
                <Badge>{courseTypeLabel(type, isAr)}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-ink-muted">{copy.notSpecified}</span>
        ),
      unpublished: (school) => school.courseTypes.length === 0,
    },
    {
      key: "accreditations",
      label: copy.accreditations,
      wide: true,
      render: (school) =>
        school.accreditations.length > 0 ? (
          // The school's own claims, as plain text.
          <span>{accreditationList(school.accreditations, locale)}</span>
        ) : (
          <span className="text-ink-muted">{copy.noneReported}</span>
        ),
    },
    {
      key: "location",
      label: copy.location,
      wide: true,
      render: (school) => {
        const city = localisedName(
          locale,
          school.city.nameEn,
          school.city.nameAr,
        );
        const country = localisedName(
          locale,
          school.country.nameEn,
          school.country.nameAr,
        );
        return (
          <>
            {city && <span className="block">{city}</span>}
            {country && <span className="text-ink-muted block">{country}</span>}
          </>
        );
      },
    },
  ];

  const tile = (school: SchoolSearchResult, variant: "tile" | "card") => (
    <CityCard
      variant={variant}
      cityName={
        localisedName(locale, school.city.nameEn, school.city.nameAr) ??
        school.name
      }
      countryName={
        localisedName(locale, school.country.nameEn, school.country.nameAr) ??
        ""
      }
      locale={locale}
      seed={school.city.slug}
    />
  );

  const remove = (school: SchoolSearchResult) =>
    removable && (
      <RemoveSchoolButton
        schoolId={school.id}
        schoolName={school.name}
        locale={locale}
        focusId={removeFocusId}
      />
    );

  const name = (school: SchoolSearchResult, id?: string) => (
    <h2 className="text-h3 font-semibold text-balance rtl:tracking-normal">
      <Link
        id={id}
        href={`/schools/${school.slug}`}
        prefetch={false}
        className="hover:text-accent underline-offset-4 hover:underline"
      >
        <bdi>{school.name}</bdi>
      </Link>
    </h2>
  );

  // One school is not a comparison, and a one-column table stretches its city
  // tile across the whole page (880 x 660 px at 1440). So one school is a card
  // at every width, and the table only exists for two or more.
  const showTable = schools.length >= 2;

  // A row no compared school publishes says nothing about the comparison, so it
  // is dropped. A single school keeps every row: "not published" is its answer.
  const hiddenForAll = (row: Row) => {
    const { unpublished } = row;
    return unpublished !== undefined && schools.every((s) => unpublished(s));
  };
  const visibleRows =
    schools.length >= 2 ? rows.filter((row) => !hiddenForAll(row)) : rows;

  return (
    <div dir={direction(locale)} lang={locale}>
      {/* From lg: the table. `contain: inline-size` keeps a wide table inside
          its own scrolling box, so it can never widen the page (an ancestor
          that sizes itself from its content would otherwise count it). */}
      {showTable && (
        <div className="border-line hidden w-full overflow-x-auto border-y [contain:inline-size] lg:block">
          {/* Fixed layout: every school gets the same width, whatever its
            content, and the table is never narrower than 16rem a school (it
            then scrolls inside its box, with the label column sticking). */}
          <table
            className="w-full table-fixed border-collapse text-start text-base"
            style={{ minWidth: `calc(11rem + ${schools.length} * 16rem)` }}
          >
            <caption className="sr-only">{copy.caption}</caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="bg-paper text-ink-muted sticky start-0 z-10 w-44 min-w-44 p-4 text-start align-top text-sm font-medium"
                >
                  {copy.criterion}
                </th>
                {schools.map((school) => (
                  <th
                    key={school.id}
                    scope="col"
                    // The column is named by the school's name alone: with the
                    // picture's label and the Remove button inside, its name was a
                    // sentence read on every cell in table navigation.
                    aria-labelledby={`compare-name-${school.id}`}
                    className="border-line min-w-64 border-s p-4 text-start align-top font-normal"
                  >
                    <div aria-hidden="true">{tile(school, "tile")}</div>
                    <div className="mt-3 flex items-start justify-between gap-2">
                      {name(school, `compare-name-${school.id}`)}
                      {remove(school)}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.key} className="border-line border-t">
                  <th
                    scope="row"
                    className="bg-paper text-ink-muted sticky start-0 z-10 p-4 text-start align-top text-sm font-medium"
                  >
                    {row.label}
                  </th>
                  {schools.map((school) => (
                    <td
                      key={school.id}
                      className="border-line text-ink border-s p-4 align-top tabular-nums"
                    >
                      {row.render(school)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Below lg (and at every width for one school): one card per school,
          the same rows as a FactList. */}
      <ul
        aria-label={copy.cardsLabel}
        className={cn("space-y-4", showTable && "lg:hidden")}
      >
        {schools.map((school) => {
          const facts: Fact[] = visibleRows.map((row) => ({
            label: row.label,
            value: row.render(school),
            wide: row.wide,
          }));
          return (
            <li key={school.id}>
              <Card as="article" className="flex min-w-0 flex-col md:flex-row">
                <div className="p-3 md:w-64 md:shrink-0 md:p-4 md:pe-0">
                  {tile(school, "card")}
                </div>
                <div className="min-w-0 flex-1 p-4 md:p-5">
                  <div className="flex items-start justify-between gap-2">
                    {name(school)}
                    {remove(school)}
                  </div>
                  <FactList
                    items={facts}
                    className="mt-5 [&_dd]:text-base [&_dd]:font-normal"
                  />
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
