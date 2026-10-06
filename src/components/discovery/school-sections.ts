import { COURSE_TYPES } from "@/server/domain/enums";
import type {
  CourseSummary,
  SchoolDetailResult,
  SchoolImage,
  SchoolPriceEntry,
} from "@/server/services/school-search.types";

/** The anchored sections of a school's page, in page order. */
export type SchoolSectionId =
  "photos" | "overview" | "courses" | "accommodation" | "about";

/** Past this many courses the list is grouped by course type. */
export const GROUP_COURSES_ABOVE = 6;

/**
 * The photographs to show: the gallery, or, for a school that has only a cover
 * photograph, that one. Never a placeholder: a school with neither has none,
 * and the page draws the labelled city card instead.
 */
export function galleryImages(
  school: Pick<
    SchoolDetailResult,
    "images" | "coverImageUrl" | "coverImageAlt"
  >,
): SchoolImage[] {
  if (school.images.length > 0) return school.images;
  if (school.coverImageUrl) {
    return [
      {
        id: "cover",
        url: school.coverImageUrl,
        // A check constraint makes alt required whenever a cover is set; an
        // empty string is only the type's fallback, and marks it decorative.
        alt: school.coverImageAlt ?? "",
        caption: null,
        position: 0,
      },
    ];
  }
  return [];
}

/**
 * Which sections the page has, and so which tabs. A tab for a section with
 * nothing in it would be a link to a heading with an apology under it, so it
 * is left out: Photos only when there are photographs, Courses and
 * Accommodation only when listed, About only when the school wrote something.
 * The overview is always there (it says what the school offers, or that it
 * offers nothing yet).
 */
export function schoolSections(
  school: Pick<
    SchoolDetailResult,
    | "images"
    | "coverImageUrl"
    | "coverImageAlt"
    | "courses"
    | "accommodations"
    | "summary"
    | "description"
    | "websiteUrl"
  >,
): SchoolSectionId[] {
  const sections: SchoolSectionId[] = [];
  if (galleryImages(school).length > 0) sections.push("photos");
  sections.push("overview");
  if (school.courses.length > 0) sections.push("courses");
  if (school.accommodations.length > 0) sections.push("accommodation");
  if (
    school.summary ||
    school.description ||
    safeWebsiteUrl(school.websiteUrl)
  ) {
    sections.push("about");
  }
  return sections;
}

export interface CourseGroup {
  /** The course type, or null for the single ungrouped list. */
  type: string | null;
  courses: CourseSummary[];
}

/**
 * A short list stays one list; a long one is grouped by course type, in the
 * catalogue's own type order (types it does not know come last), so a family
 * looking for IELTS does not read past every General English course. Within a
 * group the service's order is kept.
 */
export function groupCourses(courses: readonly CourseSummary[]): CourseGroup[] {
  if (courses.length <= GROUP_COURSES_ABOVE) {
    return [{ type: null, courses: [...courses] }];
  }

  const rank = (type: string): number => {
    const index = (COURSE_TYPES as readonly string[]).indexOf(type);
    return index === -1 ? COURSE_TYPES.length : index;
  };
  const groups = new Map<string, CourseSummary[]>();
  for (const course of courses) {
    const list = groups.get(course.courseType) ?? [];
    list.push(course);
    groups.set(course.courseType, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([type, list]) => ({ type, courses: list }));
}

export type BarPrice =
  | { kind: "none" }
  | { kind: "single"; entry: SchoolPriceEntry }
  | { kind: "several"; currencies: string[] };

/**
 * What the bottom bar can honestly say in one row. One price line is "From
 * £173 / week". Several (two currencies, or a weekly price beside a package)
 * do not fit one row and must not be reduced to one winner, so the bar names
 * the currencies and the page carries the lines.
 */
export function barPrice(prices: readonly SchoolPriceEntry[]): BarPrice {
  if (prices.length === 0) return { kind: "none" };
  const [only] = prices;
  if (prices.length === 1 && only) return { kind: "single", entry: only };
  return {
    kind: "several",
    currencies: [...new Set(prices.map((price) => price.currency))],
  };
}

/**
 * A school's website as a link target, or null. The address is typed by the
 * school, so only `http` and `https` are ever linked: a `javascript:` or
 * `data:` address would run in the visitor's page.
 */
export function safeWebsiteUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

/** What a visitor had chosen on the page, as text a URL can carry. */
export interface ApplyChoice {
  courseId: string;
  accommodationId: string;
  weeks: string;
}

export const NO_CHOICE: ApplyChoice = {
  courseId: "",
  accommodationId: "",
  weeks: "",
};

type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/**
 * The choice carried back from sign in (`?course=&accommodation=&weeks=`),
 * checked against THIS school. A course or accommodation id that is not one
 * of its published ones is dropped (a link from another school, a stale id, a
 * typo), and weeks count only for a chosen course and inside its own limits.
 * Nothing here is trusted as a price or a quote: the service takes the course
 * id and the weeks and works out the rest.
 */
export function parseApplyChoice(
  params: SearchParams,
  school: {
    courses: readonly Pick<CourseSummary, "id" | "minWeeks" | "maxWeeks">[];
    accommodations: readonly { id: string }[];
  },
): ApplyChoice {
  const course = school.courses.find((c) => c.id === first(params.course));
  const accommodation = school.accommodations.find(
    (a) => a.id === first(params.accommodation),
  );
  const raw = first(params.weeks);
  const weeks = raw !== undefined && /^\d{1,3}$/.test(raw) ? Number(raw) : null;
  const weeksOk =
    course !== undefined &&
    weeks !== null &&
    weeks >= course.minWeeks &&
    (course.maxWeeks === null || weeks <= course.maxWeeks);

  return {
    courseId: course?.id ?? "",
    accommodationId: accommodation?.id ?? "",
    weeks: weeksOk ? String(weeks) : "",
  };
}

/** The page to come back to after signing in, carrying the choice. */
export function applyReturnPath(slug: string, choice: ApplyChoice): string {
  const query = new URLSearchParams();
  if (choice.courseId) query.set("course", choice.courseId);
  if (choice.accommodationId)
    query.set("accommodation", choice.accommodationId);
  if (choice.courseId && choice.weeks) query.set("weeks", choice.weeks);
  const text = query.toString();
  return `/schools/${slug}${text ? `?${text}` : ""}#apply`;
}

/** `/login` returning to `path`, the whole path encoded as one value. */
export function loginHref(path: string): string {
  return `/login?next=${encodeURIComponent(path)}`;
}

/**
 * An address safe to put in a link or an `og:image`: `http(s)` or a path on
 * this origin, never `data:`, `javascript:` or a protocol-relative `//host`.
 * Photographs are addressed by whoever uploads them.
 */
export function safeAssetUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  if (
    text.startsWith("/") &&
    !text.startsWith("//") &&
    !text.startsWith("/\\")
  ) {
    return text;
  }
  return safeWebsiteUrl(text);
}
