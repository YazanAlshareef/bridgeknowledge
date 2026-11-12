import type { Locale } from "@/lib/locale";
import type { CourseSummary } from "@/server/services/school-search.types";

export interface RequirementRow {
  name: string;
  /** CEFR code as the school published it, or null. */
  level: string | null;
  /** Null when the course sets neither a minimum nor a maximum age. */
  age: { min: number | null; max: number | null } | null;
  /** Null = the school does not say; never read as "no". */
  placementTest: boolean | null;
  documents: string[];
  /** The school's note in the reader's language when it wrote one, else the other. */
  note: string | null;
}

/** What each course asks of a student; a field the school left empty stays null. */
export function requirementRows(
  courses: CourseSummary[],
  locale: Locale = "en",
): RequirementRow[] {
  return courses.map((course) => {
    const { noteEn, noteAr, requiresPlacementTest, documents } =
      course.requirements;
    return {
      name: course.name,
      level: course.minEnglishLevel,
      age:
        course.minAge === null && course.maxAge === null
          ? null
          : { min: course.minAge, max: course.maxAge },
      placementTest: requiresPlacementTest,
      documents,
      note: (locale === "ar" ? (noteAr ?? noteEn) : (noteEn ?? noteAr)) ?? null,
    };
  });
}

/** Today as YYYY-MM-DD in UTC (the same calendar the dates are shown in). */
function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** A real calendar date written YYYY-MM-DD (Date.parse rejects 2026-13-45). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // Date rolls 2026-02-31 over to March, so read it back: only a date that
  // survives the round trip is a real calendar day (and year 0000 is not one).
  const d = new Date(`${value}T00:00:00Z`);
  return (
    Number(value.slice(0, 4)) >= 1 &&
    !Number.isNaN(+d) &&
    d.toISOString().slice(0, 10) === value
  );
}

/**
 * Start dates a school published that have not passed, per course, soonest
 * first. A date is kept from its own day on (plain YYYY-MM-DD text compare), so
 * a school whose dates are all in the past reads as "not published yet".
 * `today` is injectable for tests.
 */
export function intakeRows(
  courses: CourseSummary[],
  today: string = todayUtc(),
): { name: string; dates: string[]; note: string | null }[] {
  return courses
    .map((c) => ({
      name: c.name,
      dates: c.intakes
        .map((i) => i.startsOn)
        .filter((d) => isIsoDate(d) && d >= today)
        .sort(),
      note: c.intakeNote,
    }))
    .filter((row) => row.dates.length > 0);
}
