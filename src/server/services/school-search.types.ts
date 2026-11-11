/**
 * The school discovery API contract — ONE definition, used by both sides.
 *
 * ## Why this file exists
 *
 * The discovery components arrived from the design environment carrying their
 * own `src/types/api.ts`, a hand-written restatement of these same shapes.
 * Two declarations of one contract drift: the copy said `city.nameEn: string`
 * where the database column is nullable, and said `lessonsPerWeek: number`
 * where the column is `integer` with no NOT NULL. Components built against the
 * optimistic copy would have rendered "null lessons/wk" the first time a school
 * left the field empty. That duplicate is deleted; this file replaces it.
 *
 * Components import from here directly. That direction is allowed: the ESLint
 * portability boundary forbids `src/server/**` importing UI, not UI importing
 * the contract. These are types only — no runtime value crosses the boundary,
 * so nothing here can pull the database client into a client bundle.
 *
 * ## RECONCILIATION REQUIRED when `ai/quinn-school-search` merges
 *
 * That branch's `school-search.service.ts` declares `SchoolSearchResult` and
 * `SchoolDetailResult` inline. It is not on `main` yet, so this file cannot
 * import from it. On merge, do NOT keep both:
 *
 *   1. Delete the two interfaces from `school-search.service.ts`.
 *   2. Have it `import type { SchoolSearchResult, SchoolDetailResult } from
 *      "./school-search.types"` and re-export them if callers expect them there.
 *   3. `PaginatedResult` is declared in both places identically — keep this one.
 *
 * Every field below matches that branch's declarations EXCEPT the image fields,
 * which are new (see docs/DECISIONS.md D-0011) and which the service does not
 * yet select. That is deliberate: the service will fail `pnpm typecheck` on
 * merge until it selects them, which is the correct failure. Silently making
 * them optional would ship school pages with no photographs.
 */

import type {
  AccreditationKind,
  ConfidenceLevel,
  PartnerStatus,
  PriceBasis,
} from "@/server/domain/catalogue";
import type { CefrLevel, CourseType, PriceUnit } from "@/server/domain/enums";

/** A school's city, as returned by the discovery endpoints. */
export interface CityRef {
  id: string;
  /** Nullable: `cities.name_en` is NOT NULL, but the join is typed defensively. */
  nameEn: string | null;
  /** Nullable: `cities.name_ar` has no NOT NULL constraint. */
  nameAr: string | null;
  slug: string;
}

/** A school's country. `code` is ISO 3166-1 alpha-2, lowercase. */
export interface CountryRef {
  code: string;
  nameEn: string;
  /** Nullable: `countries.name_ar` has no NOT NULL constraint. */
  nameAr: string | null;
  slug: string;
}

/**
 * One gallery photograph for a school.
 *
 * `alt` is NOT NULL in the database on purpose — an image a screen reader
 * cannot describe is not an accessible image, and making alt text optional is
 * how galleries end up undescribed. See docs/DECISIONS.md D-0011.
 */
export interface SchoolImage {
  id: string;
  url: string;
  alt: string;
  /** Caption shown under the image. Optional; alt text is not. */
  caption: string | null;
  /** Ascending display order within the school's gallery. */
  position: number;
}

/**
 * The lowest published-course price in one currency AND price unit.
 *
 * `lowestPriceMinor` is the CHEAPEST rate (the lowest ladder rate where a course
 * has a ladder, else its price; D-0068, D-0069), not the list price: the list
 * price stays on the course (`CourseSummary.priceAmountMinor`). It is an integer
 * in that currency's own minor unit — and
 * minor units differ: a Kuwaiti dinar is 1000 fils, a Saudi riyal 100 halalas.
 * Format with `formatMoney`, which derives the exponent from the currency
 * code. Never do arithmetic between two entries.
 *
 * `unit` says what the amount is per (`per_week`, `per_course`, `per_night`).
 * A 100.00 whole-course package and a 400.00 weekly course are different
 * things, so they are different entries, and a UI must label each with its own
 * unit instead of assuming one. When a search names a `priceUnit` the entries
 * are limited to it (and, with price bounds, to the matching courses).
 */
export interface SchoolPriceEntry {
  currency: string;
  unit: PriceUnit;
  lowestPriceMinor: number;
  /**
   * What the lowest price means: `from` and `estimate` must never be shown as
   * an exact price. Null for catalogue rows that predate provenance (D-0072).
   */
  basis?: PriceBasis | null;
  /**
   * Cheapest and dearest weekly rate of the LOWEST-priced course's ladder, in
   * the same currency; null when that course has no ladder. `lowestPriceMinor`
   * is already that ladder's minimum (the filter, the sort, the card and the
   * page header all use it); the range only adds the top of the ladder.
   */
  tierRange?: { minMinor: number; maxMinor: number } | null;
}

/**
 * A school as it appears in list, grid and comparison views.
 *
 * The course-derived summary fields (`courseTypes`, `lessonsPerWeek`,
 * `minEntryLevel`, `ageRange`, `weeks`) are computed over the school's
 * PUBLISHED courses only. Where a course leaves a limit unset, that means the
 * course is open on that side, so an unset limit on ANY published course makes
 * the school-level bound open too — a school is never described as narrower
 * than its widest course. They cover ALL of the school's published courses,
 * not only the courses matched by the filters of the search that returned it,
 * exactly as `prices` does.
 */
export interface SchoolSearchResult {
  id: string;
  slug: string;
  name: string;
  city: CityRef;
  country: CountryRef;
  summary: string | null;
  /** The Arabic summary; null until one is written (show the English one, marked). */
  summaryAr?: string | null;
  /**
   * Bodies the school SAYS it is accredited by. These are claims, never
   * platform-verified facts, and the UI must not present them as verified.
   */
  accreditations: string[];
  yearFounded: number | null;
  /**
   * Bridge Knowledge's relationship to the school. `public_information` means
   * the page was built from what the school publishes and the school has agreed
   * to nothing; a UI must say so and must not imply endorsement.
   */
  partnerStatus: PartnerStatus;
  /** The date the school's information was last checked (YYYY-MM-DD), or null. */
  checkedOn: string | null;
  /**
   * Lowest published-course price, one entry per currency the school prices
   * in, sorted by currency code.
   *
   * This is a list rather than a single amount because a school may price
   * courses in more than one currency, and there is no exchange-rate service:
   * 24000 pence cannot be compared with 11111 halalas. Collapsing them to one
   * "lowest price" would silently pick a winner across currencies. Render each
   * entry on its own; never sum, compare or sort across currencies.
   *
   * Empty only if the school has no published course, and such a school is
   * never returned by search at all.
   */
  prices: SchoolPriceEntry[];
  /** Total published courses, counted once across all currencies. */
  activeCourseCount: number;
  /** Distinct course types among published courses, in `COURSE_TYPES` order. */
  courseTypes: CourseType[];
  /**
   * Smallest and largest `lessons_per_week` among published courses that set
   * one. Null when no published course sets it.
   */
  lessonsPerWeek: { min: number; max: number } | null;
  /**
   * The LOWEST `min_english_level` among published courses, in CEFR order —
   * BUT null if any published course has no minimum, because that course is
   * open to every level and the school therefore has no entry requirement.
   * Null is "open to all levels", not "unknown".
   */
  minEntryLevel: CefrLevel | null;
  /**
   * Ages the school's published courses cover, or null when the data has no
   * age rule for it (NOT "no age limit": a UI says "not published", Q5).
   *
   * `min` is the smallest `min_age`, and `max` the largest `max_age`. Either
   * is null when ANY published course leaves that side unset (a course with
   * no maximum age takes students of any older age, so the school does too),
   * and the whole value is null when both sides end up null.
   *
   * Examples: a school with a 16+ course and a course with no age limits has
   * `ageRange: null`, NOT `{ min: 16, max: null }`. Courses (16+) and (up to
   * 25) give null too, since each side is opened by a different course.
   * Courses (no min, up to 12) and (8 to 17) give `{ min: null, max: 17 }`;
   * (16+) and (18 to 25) give `{ min: 16, max: null }`.
   */
  ageRange: { min: number | null; max: number | null } | null;
  /**
   * `min` is the shortest `min_weeks` among published courses. `max` is the
   * longest `max_weeks`, or null if any published course is open-ended.
   */
  weeks: { min: number; max: number | null };
  /** Single lead photograph. Null until the school uploads one. */
  coverImageUrl: string | null;
  /** Required whenever `coverImageUrl` is set; enforced by a check constraint. */
  coverImageAlt: string | null;
}

/** One published course, as returned by the school detail endpoint. */
export interface CourseSummary {
  id: string;
  slug: string;
  name: string;
  courseType: string;
  description: string | null;
  lessonsPerWeek: number | null;
  minWeeks: number;
  maxWeeks: number | null;
  minAge: number | null;
  maxAge: number | null;
  minEnglishLevel: string | null;
  priceAmountMinor: number;
  priceCurrency: string;
  priceUnit: string;
  enrolmentFeeMinor: number;
  /**
   * False when the school has not published an enrolment fee: `enrolmentFeeMinor`
   * is then 0 meaning "unknown", NOT free. Show "not published", never "no fee".
   */
  enrolmentFeePublished: boolean;
  /** What `priceAmountMinor` means; null on rows that predate provenance. */
  priceBasis: PriceBasis | null;
  priceNote: string | null;
  priceSourceUrl: string | null;
  /** When the price was last checked against its source (YYYY-MM-DD). */
  priceCheckedOn: string | null;
  priceConfidence: ConfidenceLevel | null;
  hoursPerWeek: number | null;
  /**
   * A reduced price that is still running. Absent (null) once `endsOn` has
   * passed: the server applies that rule so no client has to.
   */
  promo: { priceMinor: number; endsOn: string; note: string | null } | null;
  /** Weekly ladder, ascending. A tier runs until the next tier's `fromWeeks`. */
  priceTiers: { fromWeeks: number; priceMinor: number }[];
  intakes: {
    startsOn: string;
    endsOn: string | null;
    placesNote: string | null;
  }[];
  intakeNote: string | null;
  requirements: {
    noteEn: string | null;
    noteAr: string | null;
    /** Null = the school does not say. */
    requiresPlacementTest: boolean | null;
    documents: string[];
  };
}

/** One published accommodation option. */
export interface AccommodationSummary {
  id: string;
  name: string;
  accommodationType: string;
  description: string | null;
  priceAmountMinor: number;
  priceCurrency: string;
  priceUnit: string;
  isFemaleOnly: boolean;
  isMaleOnly: boolean;
  priceBasis: PriceBasis | null;
  priceNote: string | null;
  priceSourceUrl: string | null;
  priceCheckedOn: string | null;
  priceConfidence: ConfidenceLevel | null;
}

/**
 * What a school is accredited by, registered with, or merely claims. Three
 * kinds on purpose: only `quality` with `confidence: "verified"` may be shown
 * as accreditation; `registration` is a government register entry (with its
 * number); `claim_unverified` is the school's own word.
 */
export interface AccreditationRecord {
  body: string;
  kind: AccreditationKind;
  registrationNumber: string | null;
  registerUrl: string | null;
  registerShows: string | null;
  checkedOn: string | null;
  confidence: ConfidenceLevel;
}

export interface SchoolFaq {
  question: { en: string; ar: string | null };
  answer: { en: string; ar: string | null };
}

export interface SchoolSource {
  label: string;
  url: string;
  kind: string;
  retrievedOn: string;
}

/** A school detail page: everything in the list view plus its catalogue. */
export interface SchoolDetailResult {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  websiteUrl: string | null;
  city: CityRef;
  country: CountryRef;
  summary: string | null;
  accreditations: string[];
  yearFounded: number | null;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  summaryAr: string | null;
  descriptionAr: string | null;
  partnerStatus: PartnerStatus;
  sourceUrl: string | null;
  checkedOn: string | null;
  confidence: ConfidenceLevel | null;
  address: {
    text: string | null;
    mapUrl: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  /** Only what the school agreed to publish; all null otherwise. */
  contact: { email: string | null; phone: string | null; note: string | null };
  /** See `AccreditationRecord`. `accreditations` above stays the legacy list. */
  accreditationRecords: AccreditationRecord[];
  faqs: SchoolFaq[];
  sources: SchoolSource[];
  /**
   * Lowest published-course price per currency AND price unit, sorted by
   * currency code then unit: the same shape and the same rule as
   * `SchoolSearchResult.prices` (one line per `(currency, unit)`; a school
   * with a weekly price and a whole-course package has two). Empty when the
   * school has no published course.
   *
   * Derived here rather than in the UI on purpose. A component that reduces
   * over `courses` to find "the cheapest" has to compare `priceAmountMinor`
   * across currencies to do it, which is meaningless: 20000 pence and 100000
   * halalas are not on one scale. Keeping the derivation server-side means
   * the rule is enforced in one place instead of re-derived, and re-broken,
   * per component.
   */
  prices: SchoolPriceEntry[];
  /**
   * The course-derived summary, over PUBLISHED courses only, built by the same
   * query as `SchoolSearchResult`'s fields of the same names (so a school's
   * page and its card cannot disagree), with the same "open" rules: an unset
   * limit on ANY published course opens the school-level bound.
   *
   * **`weeks` is null exactly when the school has no published course** (a
   * search result always has one; a school page can be opened for a school
   * that has none yet, or only draft or archived ones). In that case
   * `courseTypes` is `[]` and the other three are null too, and a null
   * `minEntryLevel` or `ageRange` then means "nothing to describe", NOT "open
   * to every level" or "no age limit". Read `minEntryLevel`, `lessonsPerWeek`
   * and `ageRange` only when `weeks !== null`.
   *
   * `courseTypes` is the distinct course types, in `COURSE_TYPES` order.
   */
  courseTypes: CourseType[];
  /** As on `SchoolSearchResult`. Null when no published course sets it. */
  lessonsPerWeek: { min: number; max: number } | null;
  /** As on `SchoolSearchResult`. Null is "open to all levels" when `weeks !== null`. */
  minEntryLevel: CefrLevel | null;
  /** As on `SchoolSearchResult`. Null is "no age limit overall" when `weeks !== null`. */
  ageRange: { min: number | null; max: number | null } | null;
  /** As on `SchoolSearchResult`; null when the school has no published course. */
  weeks: { min: number; max: number | null } | null;
  /** Gallery, already sorted by `position` ascending. */
  images: SchoolImage[];
  courses: CourseSummary[];
  accommodations: AccommodationSummary[];
}

/**
 * One published course with the context a course page needs: its school,
 * the school's accommodation, and the school's other courses.
 */
export interface CourseDetailResult {
  course: CourseSummary;
  school: {
    id: string;
    slug: string;
    name: string;
    city: CityRef;
    country: CountryRef;
    accreditations: string[];
    coverImageUrl: string | null;
    coverImageAlt: string | null;
    partnerStatus: PartnerStatus;
    checkedOn: string | null;
    /** The school's own summary, for a course page with no description of its own. */
    summary?: string | null;
    summaryAr?: string | null;
  };
  /** The school's published accommodation, ordered as on the school page. */
  accommodations: AccommodationSummary[];
  /** The school's OTHER published courses, by name, each a whole summary. */
  otherCourses: CourseSummary[];
}

/** Envelope for any paginated list endpoint. */
export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
  };
}
