import type { Fact } from "@/components/ui/fact-list";
import type {
  SchoolDetailResult,
  SchoolSearchResult,
} from "@/server/services/school-search.types";

import type { DiscoveryCopy } from "./search-copy";

/**
 * The course-derived summary of a school, as the search and detail services
 * both return it. A school card and a school page read the same fields.
 */
export type SchoolDerived = Pick<
  SchoolSearchResult | SchoolDetailResult,
  "lessonsPerWeek" | "minEntryLevel" | "ageRange"
> & { weeks: SchoolDetailResult["weeks"] };

/**
 * The facts a school is summarised by, in the order a family compares them:
 * lessons a week, course length, minimum level, ages. One definition, used by
 * the card on /schools and the fact row on a school's page, so the two cannot
 * word the same fact differently.
 *
 * A school with no course has nothing to summarise and gets no facts. (Its
 * `minEntryLevel` is null too, but there that means "no courses", not "open to
 * every level".) Otherwise a null level reads "All levels" (some published
 * course sets no minimum), and lessons and ages are omitted when no course
 * sets them.
 */
export function schoolFacts(
  school: SchoolDerived,
  copy: DiscoveryCopy["card"],
): Fact[] {
  if (school.weeks === null) return [];

  return [
    ...(school.lessonsPerWeek
      ? [
          {
            label: copy.lessons,
            value: copy.lessonsRange(
              school.lessonsPerWeek.min,
              school.lessonsPerWeek.max,
            ),
          },
        ]
      : []),
    {
      label: copy.length,
      value: copy.weeks(school.weeks.min, school.weeks.max),
    },
    {
      label: copy.entryLevel,
      value: school.minEntryLevel ?? copy.allLevels,
    },
    ...(school.ageRange
      ? [
          {
            label: copy.ages,
            value: copy.ageRange(school.ageRange.min, school.ageRange.max),
          },
        ]
      : []),
  ];
}

/** A place name in the requested locale, falling back to whichever one exists. */
export function localisedName(
  locale: "en" | "ar",
  nameEn: string | null,
  nameAr: string | null,
): string | null {
  return locale === "ar" ? (nameAr ?? nameEn) : (nameEn ?? nameAr);
}
