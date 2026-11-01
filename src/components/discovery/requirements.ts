import type { CourseSummary } from "@/server/services/school-search.types";

export interface RequirementRow {
  name: string;
  /** CEFR code as the school published it, or null. */
  level: string | null;
  /** Null when the course sets neither a minimum nor a maximum age. */
  age: { min: number | null; max: number | null } | null;
}

/** What each course asks of a student; a field the school left empty stays null. */
export function requirementRows(courses: CourseSummary[]): RequirementRow[] {
  return courses.map((course) => ({
    name: course.name,
    level: course.minEnglishLevel,
    age:
      course.minAge === null && course.maxAge === null
        ? null
        : { min: course.minAge, max: course.maxAge },
  }));
}
