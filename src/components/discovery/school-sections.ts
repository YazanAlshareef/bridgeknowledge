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
  // The page draws these as <img src>, so an address that is not safe to link
  // (`data:`, `javascript:`, `//host`) is not offered at all.
  const safe = school.images.filter((image) => safeAssetUrl(image.url));
  if (safe.length > 0) return safe;
  const cover = safeAssetUrl(school.coverImageUrl);
  if (cover) {
    return [
      {
        id: "cover",
        url: cover,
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
  // About is read before the course and price lists: what the school says
  // about itself comes first.
  if (
    school.summary ||
    school.description ||
    safeWebsiteUrl(school.websiteUrl)
  ) {
    sections.push("about");
  }
  if (school.courses.length > 0) sections.push("courses");
  if (school.accommodations.length > 0) sections.push("accommodation");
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
 * `data:` address would run in the visitor's page. An address that carries a
 * user name or password (`https://name:pw@host/`) is refused too: it is a
 * phishing shape and no school needs one.
 */
export function safeWebsiteUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** `/login` returning to `path`, the whole path encoded as one value. */
export function loginHref(path: string): string {
  return `/login?next=${encodeURIComponent(path)}`;
}

/**
 * An address safe to put in a link, an `<img src>` or an `og:image`: `http(s)`
 * without credentials, or a path on this origin. Never `data:`, `javascript:`,
 * a protocol-relative `//host`, or any of those hidden behind a control
 * character: browsers delete tab, newline and CR when they parse a URL, so
 * `"/<TAB>/evil.test/x"` is `//evil.test/x`. Photographs are addressed by
 * whoever uploads them. Everything that draws a photograph goes through this.
 */
export function safeAssetUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  // No control character or whitespace anywhere: a real address has none (a
  // space is written %20), and each one is a way to disguise another host.
  if (/[\u0000-\u001f\u007f\s]/.test(text)) return null;
  if (text.startsWith("/")) {
    if (text.startsWith("//") || text.startsWith("/\\")) return null;
    // A path must stay on this origin once the browser has parsed it.
    try {
      const base = "http://same-origin.invalid";
      return new URL(text, base).origin === base ? text : null;
    } catch {
      return null;
    }
  }
  return safeWebsiteUrl(text);
}
