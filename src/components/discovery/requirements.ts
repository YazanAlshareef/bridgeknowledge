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

/** Start dates a school published, per course, soonest first. */
export function intakeRows(
  courses: CourseSummary[],
): { name: string; dates: string[]; note: string | null }[] {
  return courses
    .filter((c) => c.intakes.length > 0)
    .map((c) => ({
      name: c.name,
      dates: [...c.intakes].map((i) => i.startsOn).sort(),
      note: c.intakeNote,
    }));
}
