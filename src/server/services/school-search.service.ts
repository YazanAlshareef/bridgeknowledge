import {
  and,
  eq,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";

import { db } from "@/server/db/client";
import {
  schools,
  courses,
  cities,
  countries,
  accommodations,
  courseIntakes,
  coursePriceTiers,
  schoolAccreditations,
  schoolFaqs,
  schoolImages,
  schoolSources,
} from "@/server/db/schema";
import type {
  AccreditationKind,
  ConfidenceLevel,
  PartnerStatus,
  PriceBasis,
} from "@/server/domain/catalogue";
import type {
  CefrLevel,
  CourseType,
  PriceUnit,
  PublicationStatus,
} from "@/server/domain/enums";
import { CEFR_LEVELS, COURSE_TYPES, PRICE_UNITS } from "@/server/domain/enums";
import { type Actor } from "@/server/auth/context";
import { notFound, validationFailed } from "@/server/errors";
import { z } from "zod";

import type {
  AccommodationSummary,
  CityRef,
  CountryRef,
  CourseDetailResult,
  CourseSummary,
  PaginatedResult,
  SchoolDetailResult,
  SchoolImage,
  SchoolPriceEntry,
  SchoolSearchResult,
} from "./school-search.types";
import { courseHighMinor, courseLowMinor } from "./course-price-sql";

/** Longest slug accepted by the by-slug reads; slugs are short identifiers. */
const MAX_SLUG_LENGTH = 200;

/**
 * The only publication status this service ever reads.
 *
 * It appeared at eight sites under two different idioms (`satisfies` and
 * `as`), which is eight chances to typo a status into a string that compiles
 * and silently widens what the public catalogue returns. One constant, typed
 * once.
 */
const PUBLISHED = "published" satisfies PublicationStatus;

/** Hard maximum page size enforced server-side (also a Zod upper bound). */
const MAX_PAGE_SIZE = 50;
const DEFAULT_PAGE_SIZE = 20;

/**
 * School search query parameters with strict Zod validation.
 * All filtering is server-side; published schools only.
 *
 * - `.strict()` rejects unknown query parameters outright.
 * - Numeric parameters are coerced and validated as bounded integers, so
 *   garbage like `page=abc` returns a 400 instead of silently becoming 1.
 * - `currency` is REQUIRED whenever `minPrice` or `maxPrice` is present:
 *   prices are stored in per-currency minor units and there is no exchange
 *   rate service yet, so comparing amounts without an explicit currency would
 *   compare SAR minor units against GBP minor units.
 */
const MIN_PAGE_SIZE = 1;
const MAX_PAGES = 10_000;
const MAX_PRICE_MINOR = 1_000_000_000; // 10 million in major units — sanity bound
const MAX_DURATION_WEEKS = 520; // 10 years — sanity bound

/**
 * The orders a caller may ask for.
 *
 * Price sorts are per-currency and Zod requires `currency` alongside them.
 * This is the same incomparability that already governs `minPrice`/`maxPrice`:
 * 9000 pence and 9000 halalas are not on one axis, so "cheapest first" is not
 * a question that has an answer until a currency is named. Guessing one —
 * picking each school's lowest amount whatever its currency — would order the
 * list by an accident of how many minor units a currency happens to have.
 */
const SORT_ORDERS = ["name", "price_asc", "price_desc"] as const;

export type SchoolSortOrder = (typeof SORT_ORDERS)[number];

/**
 * Free text from a query string. Postgres cannot store 0x00 in a text value
 * and raises an error for it ("invalid byte sequence for encoding UTF8"),
 * which surfaced as a 500 for what is a caller mistake; so every free-text
 * parameter refuses it here and becomes a 422 `validation_failed`.
 */
const noNul = (value: string) => !value.includes("\0");
const NUL_MESSAGE = "must not contain a NUL character";

const schoolSearchParamsSchema = z
  .object({
    page: z.coerce.number().int().min(1).max(MAX_PAGES).default(1),
    pageSize: z.coerce
      .number()
      .int()
      .min(MIN_PAGE_SIZE)
      .max(MAX_PAGE_SIZE)
      .default(DEFAULT_PAGE_SIZE),
    name: z.string().min(1).max(200).refine(noNul, NUL_MESSAGE).optional(),
    country: z.string().length(2).refine(noNul, NUL_MESSAGE).optional(),
    city: z.string().min(1).max(100).refine(noNul, NUL_MESSAGE).optional(),
    courseType: z.enum(COURSE_TYPES).optional(),
    minPrice: z.coerce.number().int().min(0).max(MAX_PRICE_MINOR).optional(),
    maxPrice: z.coerce.number().int().min(0).max(MAX_PRICE_MINOR).optional(),
    currency: z.string().length(3).refine(noNul, NUL_MESSAGE).optional(),
    /**
     * Which price unit `minPrice`, `maxPrice` and a price sort mean. Without
     * it a bound compares minor units whatever each course's `price_unit` is,
     * so "at most 300 a week" also matches a 150.00 whole-course package.
     * With it, the unit is one more criterion on the SAME course inside the
     * EXISTS, so a single course must satisfy the unit, the currency and the
     * bounds together. Optional: absent changes nothing.
     */
    priceUnit: z.enum(PRICE_UNITS).optional(),
    minDuration: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_DURATION_WEEKS)
      .optional(),
    maxDuration: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_DURATION_WEEKS)
      .optional(),
    /**
     * The student's CURRENT English level. Matches schools with a published
     * course they could join: one with no minimum, or a minimum at or below
     * this level. Combined with the other course criteria inside the same
     * EXISTS, so a single course must satisfy all of them.
     */
    level: z.enum(CEFR_LEVELS).optional(),
    sort: z.enum(SORT_ORDERS).default("name"),
  })
  .strict()
  .refine(
    (p) =>
      (p.minPrice === undefined && p.maxPrice === undefined) ||
      p.currency !== undefined,
    {
      message: "currency is required when minPrice or maxPrice is provided",
      path: ["currency"],
    },
  )
  .refine((p) => p.sort === "name" || p.currency !== undefined, {
    message: "currency is required when sorting by price",
    path: ["currency"],
  });

type SchoolSearchQuery = z.infer<typeof schoolSearchParamsSchema>;

/*
 * The shapes this service returns live in ./school-search.types.ts and are
 * re-exported here for callers that already import from the service.
 *
 * They are DEFINED there, not here, because the UI imports them too and two
 * copies of one shape drift apart silently: typecheck compares each side
 * against its own copy and passes while the rendered page is wrong. That
 * happened on this endpoint - the service returned `prices` while the card
 * read `lowestPriceMinor`, and every price rendered blank with a green
 * build. See the guard in tests/unit/school-search-contract.test.ts.
 */
export type {
  SchoolPriceEntry,
  SchoolSearchResult,
  SchoolDetailResult,
  CourseDetailResult,
  PaginatedResult,
  CityRef,
  CountryRef,
  SchoolImage,
  CourseSummary,
  AccommodationSummary,
};

/**
 * Order price entries by currency code, then by unit in `PRICE_UNITS` order.
 * Deterministic output; nothing compares amounts.
 */
function comparePriceEntries(a: SchoolPriceEntry, b: SchoolPriceEntry): number {
  return (
    a.currency.localeCompare(b.currency) ||
    PRICE_UNITS.indexOf(a.unit) - PRICE_UNITS.indexOf(b.unit)
  );
}

/** Cheapest and dearest rate of a ladder; null when there is no spread to show. */
function tierRangeOf(
  tiers: readonly { priceMinor: number }[] | undefined,
): { minMinor: number; maxMinor: number } | null {
  if (!tiers || tiers.length < 2) return null;
  const rates = tiers.map((t) => t.priceMinor);
  const minMinor = Math.min(...rates);
  const maxMinor = Math.max(...rates);
  return minMinor < maxMinor ? { minMinor, maxMinor } : null;
}

/**
 * Lowest amount per currency AND price unit, sorted by currency code then unit.
 *
 * Nothing here compares or combines amounts ACROSS currencies (no exchange
 * rate in this system; the minor units differ — a Kuwaiti dinar is 1000 fils,
 * a Saudi riyal 100 halalas) or across units (a whole-course package and a
 * weekly price are not on one scale either).
 */
export function lowestPerCurrencyAndUnit(
  rows: readonly {
    priceCurrency: string;
    priceUnit: string;
    priceAmountMinor: number;
    priceBasis: PriceBasis | null;
    priceTiers?: readonly { priceMinor: number }[];
  }[],
): SchoolPriceEntry[] {
  const lowest = new Map<string, SchoolPriceEntry>();

  for (const row of rows) {
    const key = `${row.priceCurrency}|${row.priceUnit}`;
    const current = lowest.get(key);
    // A course's cheapest rate is its ladder minimum when it has a ladder: the
    // stored price is its LIST price (the top), which is not what it costs from.
    const low = Math.min(
      row.priceAmountMinor,
      ...(row.priceTiers ?? []).map((t) => t.priceMinor),
    );
    if (current === undefined || low < current.lowestPriceMinor) {
      lowest.set(key, {
        currency: row.priceCurrency,
        unit: row.priceUnit as PriceUnit,
        lowestPriceMinor: low,
        basis: row.priceBasis,
        tierRange: tierRangeOf(row.priceTiers),
      });
    }
  }

  return [...lowest.values()].sort(comparePriceEntries);
}

/**
 * Escape the metacharacters of a LIKE/ILIKE pattern.
 *
 * `%` matches any run of characters, `_` any single one, and `\` escapes
 * either. Interpolating raw user input into a pattern therefore lets a visitor
 * change what the filter MEANS rather than what it matches: `city=%` matched
 * every city, which is the exact opposite of filtering, and `bk_order-city`
 * quietly matched `bk-order-city`.
 *
 * Postgres treats `\` as the escape character for LIKE by default, so no
 * `ESCAPE` clause is needed — but the backslash itself has to be escaped
 * first, or `\%` typed by a user would escape the `%` we add after it.
 */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * City and country references, built from the columns both queries select.
 *
 * `search` and `getBySlug` each carried a byte-identical copy of this block.
 * Two copies of one mapping drift: a field added to `CityRef` gets filled in
 * on the page a developer happened to be looking at and left null on the
 * other, and nothing fails.
 */
function toCityRef(row: {
  cityId: string;
  cityNameEn: string;
  cityNameAr: string | null;
  citySlug: string;
}): CityRef {
  return {
    id: row.cityId,
    nameEn: row.cityNameEn,
    nameAr: row.cityNameAr,
    slug: row.citySlug,
  };
}

function toCountryRef(row: {
  countryCode: string;
  countryNameEn: string;
  countryNameAr: string | null;
  countrySlug: string;
}): CountryRef {
  return {
    code: row.countryCode,
    nameEn: row.countryNameEn,
    nameAr: row.countryNameAr,
    slug: row.countrySlug,
  };
}

/**
 * The full WHERE clause for a school search.
 *
 * ONE clause drives both the count query and the data query. If they ever
 * diverge, `totalItems` stops matching the number of rows you get by paging
 * through all results — a paginator that lies about its own length.
 *
 * Course-level criteria go in an EXISTS subquery rather than a join, because
 * a join fans out: a school with three matching courses would come back three
 * times and be counted three times. That bug shipped on this endpoint once.
 */
function buildSchoolConditions(params: SchoolSearchQuery): SQL[] {
  // All filters are combined into ONE shared WHERE clause over `schools`.
  // The same clause drives both the count query and the data query, so
  // totalItems always equals the number of rows you get by paging through
  // all results. Course-level criteria use EXISTS subqueries, which cannot
  // duplicate a school no matter how many matching courses it has.
  const conditions: SQL[] = [eq(schools.status, PUBLISHED)];

  if (params.name) {
    conditions.push(ilike(schools.name, `%${escapeLike(params.name)}%`));
  }

  // Country filter (school -> city -> country relationship).
  if (params.country) {
    conditions.push(
      sql`exists (select 1 from ${cities}
                    inner join ${countries} on ${eq(cities.countryCode, countries.code)}
                   where ${eq(cities.id, schools.cityId)}
                     and ${eq(countries.code, params.country.toLowerCase())})`,
    );
  }

  // City filter (by slug). An EQUALITY test, not a pattern: a slug is an
  // exact identifier, and `ilike` gave `%` and `_` wildcard meaning in a
  // field where a visitor can only ever mean one city. Slugs are stored
  // lower-case, so lower-casing the input is the whole of the
  // case-insensitivity this needs.
  if (params.city) {
    conditions.push(
      sql`exists (select 1 from ${cities}
                   where ${eq(cities.id, schools.cityId)}
                     and ${eq(cities.slug, params.city.toLowerCase())})`,
    );
  }

  // Course-level filters. Each restricts to schools having at least one
  // PUBLISHED course satisfying ALL of the requested course criteria.
  const courseConditions = [];

  if (params.courseType) {
    // Validated against the canonical COURSE_TYPES enum by Zod, so it is
    // safe to compare directly against the Postgres enum column.
    courseConditions.push(
      eq(courses.courseType, params.courseType satisfies CourseType),
    );
  }

  // Currency filters on its own: a school qualifies if it has at least one
  // published course priced in that currency, even without price bounds.
  if (params.currency) {
    courseConditions.push(
      eq(courses.priceCurrency, params.currency.toUpperCase()),
    );
  }

  // The price unit is a course criterion like the currency: the course the
  // bounds are tested against must be priced in it. The value is a member of
  // the PRICE_UNITS enum (Zod), and is bound as a parameter either way.
  if (params.priceUnit) {
    courseConditions.push(
      eq(courses.priceUnit, params.priceUnit satisfies PriceUnit),
    );
  }

  // Price bounds apply WITHIN the requested currency only (Zod requires
  // currency whenever a price bound is present). Amounts are never compared
  // across currencies.
  // A course matches when its published range [cheapest rate, dearest rate]
  // (its price ladder, else its price) OVERLAPS the requested [min, max].
  if (params.minPrice !== undefined) {
    courseConditions.push(sql`${courseHighMinor} >= ${params.minPrice}`);
  }
  if (params.maxPrice !== undefined) {
    courseConditions.push(sql`${courseLowMinor} <= ${params.maxPrice}`);
  }

  // English level: the course admits a student at `level` when it has no
  // minimum or its minimum is at or below that level. `cefr_level` is a
  // Postgres enum, so `<=` follows declaration order, A1 < ... < C2 — pinned
  // to CEFR_LEVELS by a test in tests/integration/school-search-enrichment.
  // `or()` parenthesises, so the disjunction cannot escape the EXISTS
  // conjunction the way the minDuration fragment once did.
  if (params.level !== undefined) {
    courseConditions.push(
      or(
        isNull(courses.minEnglishLevel),
        lte(courses.minEnglishLevel, params.level satisfies CefrLevel),
      ),
    );
  }

  // Duration overlap: the course can accommodate the requested window.
  if (params.minDuration !== undefined) {
    // The parentheses are load-bearing. Without them SQL binds AND tighter
    // than OR, so this fragment escapes the surrounding conjunction and the
    // EXISTS subquery reads as
    //   (published AND this school AND maxWeeks IS NULL) OR maxWeeks >= n
    // whose second branch drops BOTH the published check and the school
    // match. A school whose only course is a draft was confirmed to be
    // returned by minDuration. Regression test: "does not let a draft course
    // satisfy a duration filter".
    courseConditions.push(
      sql`(${courses.maxWeeks} IS NULL OR ${courses.maxWeeks} >= ${params.minDuration})`,
    );
  }
  if (params.maxDuration !== undefined) {
    courseConditions.push(sql`${courses.minWeeks} <= ${params.maxDuration}`);
  }

  // Baseline: every catalogue entry needs at least one published course —
  // a published school with zero published courses is neither returned nor
  // counted. With extra course criteria, it needs one course satisfying all
  // of them.
  conditions.push(
    sql`exists (select 1 from ${courses} where ${and(
      eq(courses.status, PUBLISHED),
      eq(courses.schoolId, schools.id),
      ...courseConditions,
    )})`,
  );

  return conditions;
}

/**
 * The course conditions that say which prices a query is ABOUT: the unit when
 * `priceUnit` is given, and, when there are price bounds, the currency and
 * bounds too. The price lines on a result and the price sort use exactly
 * these, so the figure a card shows, the filter that matched it and the order
 * it sits in cannot disagree. (Courses of another type, level or length are
 * not excluded here: those narrow WHICH SCHOOLS match, not which price a
 * school quotes.)
 */
function priceFocusConditions(
  params: Pick<
    SchoolSearchQuery,
    "priceUnit" | "currency" | "minPrice" | "maxPrice"
  >,
): SQL[] {
  const conditions: SQL[] = [];
  if (params.priceUnit) {
    conditions.push(
      eq(courses.priceUnit, params.priceUnit satisfies PriceUnit),
    );
  }
  if (params.minPrice !== undefined || params.maxPrice !== undefined) {
    // Zod requires `currency` whenever a bound is present.
    if (params.currency) {
      conditions.push(eq(courses.priceCurrency, params.currency.toUpperCase()));
    }
    // The same overlap rule as the filter, so the line a card shows is made
    // of the courses that made the school match.
    if (params.minPrice !== undefined) {
      conditions.push(sql`${courseHighMinor} >= ${params.minPrice}`);
    }
    if (params.maxPrice !== undefined) {
      conditions.push(sql`${courseLowMinor} <= ${params.maxPrice}`);
    }
  }
  return conditions;
}

/**
 * The ORDER BY for a school search.
 */
function buildOrderBy(params: SchoolSearchQuery): SQL[] {
  // Ordering. `schools.id` is always the last key: equal sort values have no
  // guaranteed order in Postgres, and an unstable order across pages lets
  // the same school appear twice while another never appears at all.
  //
  // A price sort orders by the school's LOWEST published price IN THE
  // REQUESTED CURRENCY, which is why `currency` is mandatory alongside it.
  // The guard below re-states that invariant instead of trusting the Zod
  // refinement to be the only way into this method.
  const priceSortCurrency =
    params.sort === "name" ? undefined : params.currency?.toUpperCase();

  if (params.sort !== "name" && priceSortCurrency === undefined) {
    throw validationFailed("currency is required when sorting by price");
  }

  // The unit and bounds the query is about (the same as the price lines'),
  // so the order is by the figure each result shows.
  const focus = priceFocusConditions(params);
  const nameOrder = [sql`${schools.name} asc`, sql`${schools.id} asc`];
  const orderBy = priceSortCurrency
    ? [
        sql`(
          select min(${courseLowMinor}) from ${courses}
           where ${eq(courses.schoolId, schools.id)}
             and ${eq(courses.status, PUBLISHED)}
             and ${eq(courses.priceCurrency, priceSortCurrency)}
             ${focus.length > 0 ? sql`and ${and(...focus)}` : sql``}
        ) ${params.sort === "price_asc" ? sql`asc` : sql`desc`} nulls last`,
        ...nameOrder,
      ]
    : nameOrder;

  return orderBy;
}

/**
 * Lowest published price per currency and unit, for a page of schools.
 *
 * Deliberately a SECOND query rather than a join onto the main one. Grouping
 * by currency in the main query multiplies the school row by the number of
 * currencies it teaches in, so a school pricing in GBP and SAR came back
 * twice and was counted twice. Grouping here instead keeps one row per school
 * with several price entries hanging off it.
 *
 * `focus` limits the lines to the unit (and bounded prices) the query is
 * about; absent, they cover every published course.
 */
async function fetchPricesBySchool(
  schoolIds: string[],
  focus: SQL[] = [],
): Promise<Map<string, SchoolPriceEntry[]>> {
  const pricesBySchool = new Map<string, SchoolPriceEntry[]>();
  if (schoolIds.length === 0) return pricesBySchool;

  const priceRows = await db()
    .select({
      schoolId: courses.schoolId,
      currency: courses.priceCurrency,
      unit: courses.priceUnit,
      lowestPriceMinor: sql<number>`min(${courseLowMinor})`.mapWith(Number),
      // The basis of the course that IS the lowest price (ties: lowest id),
      // so a "from" price is never presented as exact.
      basis: sql<PriceBasis | null>`(array_agg(${courses.priceBasis} order by ${courseLowMinor} asc, ${courses.id} asc))[1]`,
      lowestCourseId: sql<string>`(array_agg(${courses.id} order by ${courseLowMinor} asc, ${courses.id} asc))[1]`,
    })
    .from(courses)
    .where(
      and(
        eq(courses.status, PUBLISHED),
        inArray(courses.schoolId, schoolIds),
        ...focus,
      ),
    )
    .groupBy(courses.schoolId, courses.priceCurrency, courses.priceUnit);

  const tierRows = priceRows.length
    ? await db()
        .select({
          courseId: coursePriceTiers.courseId,
          priceMinor: coursePriceTiers.priceMinor,
        })
        .from(coursePriceTiers)
        .where(
          inArray(
            coursePriceTiers.courseId,
            priceRows.map((r) => r.lowestCourseId),
          ),
        )
    : [];

  for (const row of priceRows) {
    const list = pricesBySchool.get(row.schoolId) ?? [];
    list.push({
      currency: row.currency,
      unit: row.unit,
      lowestPriceMinor: row.lowestPriceMinor,
      basis: row.basis,
      tierRange: tierRangeOf(
        tierRows.filter((t) => t.courseId === row.lowestCourseId),
      ),
    });
    pricesBySchool.set(row.schoolId, list);
  }

  return pricesBySchool;
}

type CourseDerived = Pick<
  SchoolSearchResult,
  "courseTypes" | "lessonsPerWeek" | "minEntryLevel" | "ageRange" | "weeks"
>;

/**
 * Course-derived summary fields, for a page of schools.
 *
 * A third grouped query over PUBLISHED courses, keyed by school, for the same
 * reason as `fetchPricesBySchool`: joining courses onto the main query fans
 * the school row out. One row per school comes back.
 *
 * Every "open" rule rests on comparing `count(col)` (rows with the column set;
 * aggregates skip NULLs) with `count(*)`: when they differ, at least one
 * published course leaves that limit unset, which means that course is open on
 * that side, so the school-level bound is open too. `min()`/`max()` alone would
 * silently ignore the unrestricted course and understate what the school
 * accepts.
 *
 * `min(min_english_level)` is Postgres's enum aggregate and follows enum
 * declaration order (A1 < ... < C2), the same order the `level` filter uses.
 */
async function fetchCourseSummariesBySchool(
  schoolIds: string[],
): Promise<Map<string, CourseDerived>> {
  const summaries = new Map<string, CourseDerived>();
  if (schoolIds.length === 0) return summaries;

  const rows = await db()
    .select({
      schoolId: courses.schoolId,
      courseTypes: sql<
        string[]
      >`array_agg(distinct ${courses.courseType}::text)`,
      total: sql<number>`count(*)::int`,
      lessonsSet: sql<number>`count(${courses.lessonsPerWeek})::int`,
      minLessons: sql<number | null>`min(${courses.lessonsPerWeek})`,
      maxLessons: sql<number | null>`max(${courses.lessonsPerWeek})`,
      levelSet: sql<number>`count(${courses.minEnglishLevel})::int`,
      lowestLevel: sql<CefrLevel | null>`min(${courses.minEnglishLevel})::text`,
      minAgeSet: sql<number>`count(${courses.minAge})::int`,
      maxAgeSet: sql<number>`count(${courses.maxAge})::int`,
      lowestMinAge: sql<number | null>`min(${courses.minAge})`,
      highestMaxAge: sql<number | null>`max(${courses.maxAge})`,
      shortestWeeks: sql<number>`min(${courses.minWeeks})`,
      maxWeeksSet: sql<number>`count(${courses.maxWeeks})::int`,
      longestWeeks: sql<number | null>`max(${courses.maxWeeks})`,
    })
    .from(courses)
    .where(
      and(eq(courses.status, PUBLISHED), inArray(courses.schoolId, schoolIds)),
    )
    .groupBy(courses.schoolId);

  for (const row of rows) {
    const minAge = row.minAgeSet < row.total ? null : row.lowestMinAge;
    const maxAge = row.maxAgeSet < row.total ? null : row.highestMaxAge;

    summaries.set(row.schoolId, {
      courseTypes: COURSE_TYPES.filter((type) =>
        row.courseTypes.includes(type),
      ),
      lessonsPerWeek:
        row.lessonsSet === 0 ||
        row.minLessons === null ||
        row.maxLessons === null
          ? null
          : { min: row.minLessons, max: row.maxLessons },
      minEntryLevel: row.levelSet < row.total ? null : row.lowestLevel,
      // No limit on either side is "no age restriction", the same thing as no
      // course setting one, so it is null rather than { min: null, max: null }.
      ageRange:
        minAge === null && maxAge === null
          ? null
          : { min: minAge, max: maxAge },
      weeks: {
        min: row.shortestWeeks,
        max: row.maxWeeksSet < row.total ? null : row.longestWeeks,
      },
    });
  }

  return summaries;
}

/**
 * One `SchoolSearchResult` per school matching `where`, with its prices.
 *
 * Shared by `search` and `byIds`, so a school on the comparison page is the
 * same object, built by the same query, as the card that led there. Two copies
 * of this select would drift the way the old hand-written API types did.
 */
async function selectSchoolResults(
  where: SQL | undefined,
  orderBy: SQL[],
  page: { limit: number; offset: number },
  priceFocus: SQL[] = [],
): Promise<SchoolSearchResult[]> {
  // Data: exactly one row per school. No join fan-out onto courses — the
  // published-course count lives in a correlated subquery.
  const schoolRows = await db()
    .select({
      id: schools.id,
      slug: schools.slug,
      name: schools.name,
      summary: schools.summary,
      summaryAr: schools.summaryAr,
      accreditations: schools.accreditations,
      yearFounded: schools.yearFounded,
      partnerStatus: schools.partnerStatus,
      checkedOn: schools.checkedOn,
      coverImageUrl: schools.coverImageUrl,
      coverImageAlt: schools.coverImageAlt,
      cityId: schools.cityId,
      cityNameEn: cities.nameEn,
      cityNameAr: cities.nameAr,
      citySlug: cities.slug,
      countryCode: countries.code,
      countryNameEn: countries.nameEn,
      countryNameAr: countries.nameAr,
      countrySlug: countries.slug,
      activeCourseCount: sql<number>`(
        select count(*)::int from ${courses}
         where ${eq(courses.schoolId, schools.id)}
           and ${eq(courses.status, PUBLISHED)}
      )`.mapWith(Number),
    })
    .from(schools)
    .innerJoin(cities, eq(schools.cityId, cities.id))
    .innerJoin(countries, eq(cities.countryCode, countries.code))
    .where(where)
    .orderBy(...orderBy)
    .limit(page.limit)
    .offset(page.offset);

  // Per-currency lowest prices for the schools on this page only. Grouping
  // happens here — never in the main query — so a school teaching in two
  // currencies yields ONE row with TWO price entries. Amounts stay grouped
  // by currency and are never combined across currencies.
  const schoolIds = schoolRows.map((r) => r.id);
  const [pricesBySchool, derivedBySchool] = await Promise.all([
    fetchPricesBySchool(schoolIds, priceFocus),
    fetchCourseSummariesBySchool(schoolIds),
  ]);

  return schoolRows.flatMap((row) => {
    // A school whose last published course vanished between the two queries
    // has nothing to summarise, and search never returns such a school.
    const derived = derivedBySchool.get(row.id);
    if (!derived) return [];

    return {
      ...derived,
      id: row.id,
      slug: row.slug,
      name: row.name,
      city: toCityRef(row),
      country: toCountryRef(row),
      summary: row.summary,
      summaryAr: row.summaryAr,
      accreditations: row.accreditations ?? [],
      yearFounded: row.yearFounded,
      partnerStatus: row.partnerStatus as PartnerStatus,
      checkedOn: row.checkedOn,
      // A check constraint guarantees url and alt are both set or both null,
      // so a card can never render an image a screen reader cannot describe.
      coverImageUrl: row.coverImageUrl,
      coverImageAlt: row.coverImageAlt,
      // Sorted by currency code, then unit, so output is deterministic.
      prices: (pricesBySchool.get(row.id) ?? []).sort(comparePriceEntries),
      activeCourseCount: row.activeCourseCount,
    } satisfies SchoolSearchResult;
  });
}

/**
 * The columns of `CourseSummary`, selected once.
 *
 * `getBySlug` and `getCourse` both return course rows in this shape. The select
 * lists exactly the fields of the DTO, so `satisfies CourseSummary` at the call
 * site stops compiling if a column is dropped here or added to the type.
 */
const COURSE_SUMMARY_COLUMNS = {
  id: courses.id,
  slug: courses.slug,
  name: courses.name,
  courseType: courses.courseType,
  description: courses.description,
  lessonsPerWeek: courses.lessonsPerWeek,
  minWeeks: courses.minWeeks,
  maxWeeks: courses.maxWeeks,
  minAge: courses.minAge,
  maxAge: courses.maxAge,
  minEnglishLevel: courses.minEnglishLevel,
  priceAmountMinor: courses.priceAmountMinor,
  priceCurrency: courses.priceCurrency,
  priceUnit: courses.priceUnit,
  enrolmentFeeMinor: courses.enrolmentFeeMinor,
  enrolmentFeePublished: courses.enrolmentFeePublished,
  priceBasis: courses.priceBasis,
  priceNote: courses.priceNote,
  priceSourceUrl: courses.priceSourceUrl,
  priceCheckedOn: courses.priceCheckedOn,
  priceConfidence: courses.priceConfidence,
  hoursPerWeek: courses.hoursPerWeek,
  promoPriceMinor: courses.promoPriceMinor,
  promoEndsOn: courses.promoEndsOn,
  promoNote: courses.promoNote,
  intakeNote: courses.intakeNote,
  requirementsNoteEn: courses.requirementsNoteEn,
  requirementsNoteAr: courses.requirementsNoteAr,
  requiresPlacementTest: courses.requiresPlacementTest,
  requiredDocuments: courses.requiredDocuments,
};

const ACCOMMODATION_SUMMARY_COLUMNS = {
  id: accommodations.id,
  name: accommodations.name,
  accommodationType: accommodations.accommodationType,
  description: accommodations.description,
  priceAmountMinor: accommodations.priceAmountMinor,
  priceCurrency: accommodations.priceCurrency,
  priceUnit: accommodations.priceUnit,
  isFemaleOnly: accommodations.isFemaleOnly,
  isMaleOnly: accommodations.isMaleOnly,
  priceBasis: accommodations.priceBasis,
  priceNote: accommodations.priceNote,
  priceSourceUrl: accommodations.priceSourceUrl,
  priceCheckedOn: accommodations.priceCheckedOn,
  priceConfidence: accommodations.priceConfidence,
};

/**
 * A published school by slug, with its city and country; undefined when the
 * slug is unknown or the school is not published. Shared by `getBySlug` and
 * `getCourse`, so the two cannot disagree about what "published" means.
 */
async function selectPublishedSchoolBySlug(slug: string) {
  const rows = await db()
    .select({
      id: schools.id,
      slug: schools.slug,
      name: schools.name,
      description: schools.description,
      websiteUrl: schools.websiteUrl,
      summary: schools.summary,
      accreditations: schools.accreditations,
      yearFounded: schools.yearFounded,
      coverImageUrl: schools.coverImageUrl,
      coverImageAlt: schools.coverImageAlt,
      summaryAr: schools.summaryAr,
      descriptionAr: schools.descriptionAr,
      partnerStatus: schools.partnerStatus,
      sourceUrl: schools.sourceUrl,
      checkedOn: schools.checkedOn,
      confidence: schools.confidence,
      addressText: schools.addressText,
      mapUrl: schools.mapUrl,
      latitude: schools.latitude,
      longitude: schools.longitude,
      contactEmail: schools.contactEmail,
      contactPhone: schools.contactPhone,
      contactNote: schools.contactNote,
      cityId: schools.cityId,
      countryCode: cities.countryCode,
      cityNameEn: cities.nameEn,
      cityNameAr: cities.nameAr,
      citySlug: cities.slug,
      countryNameEn: countries.nameEn,
      countryNameAr: countries.nameAr,
      countrySlug: countries.slug,
    })
    .from(schools)
    .innerJoin(cities, eq(schools.cityId, cities.id))
    .innerJoin(countries, eq(cities.countryCode, countries.code))
    .where(and(eq(schools.slug, slug), eq(schools.status, PUBLISHED)))
    .limit(1);

  return rows[0];
}

/** A school's published courses, in a stable display order. */
async function selectPublishedCourses(
  schoolId: string,
): Promise<CourseSummary[]> {
  const rows = await db()
    .select(COURSE_SUMMARY_COLUMNS)
    .from(courses)
    .where(and(eq(courses.schoolId, schoolId), eq(courses.status, PUBLISHED)))
    // Without an ORDER BY, Postgres is free to return these rows in any
    // order it likes, and to return a DIFFERENT order for the same query a
    // moment later. A course list that reshuffles between two identical
    // requests is a page the reader cannot trust. `id` breaks ties, since
    // nothing stops a school naming two courses the same.
    .orderBy(courses.minWeeks, courses.name, courses.id);

  // Natural order (item 7): "6 weeks" before "10 weeks". The query order is
  // only a stable base; shortest course first, then names with numbers read as
  // numbers. A stable sort keeps the id tie-break.
  const collator = new Intl.Collator("en", { numeric: true });
  rows.sort(
    (a, b) => a.minWeeks - b.minWeeks || collator.compare(a.name, b.name),
  );

  const ids = rows.map((r) => r.id);
  const [tierRows, intakeRows] =
    ids.length === 0
      ? [[], []]
      : await Promise.all([
          db()
            .select()
            .from(coursePriceTiers)
            .where(inArray(coursePriceTiers.courseId, ids))
            .orderBy(coursePriceTiers.fromWeeks),
          db()
            .select()
            .from(courseIntakes)
            .where(inArray(courseIntakes.courseId, ids))
            .orderBy(courseIntakes.startsOn),
        ]);

  // A promotion that has ended is not a price: hidden here, once, for every
  // client. Dates are YYYY-MM-DD, so string comparison is date comparison.
  const today = new Date().toISOString().slice(0, 10);

  return rows.map((row) => {
    const {
      promoPriceMinor,
      promoEndsOn,
      promoNote,
      requirementsNoteEn,
      requirementsNoteAr,
      requiresPlacementTest,
      requiredDocuments,
      ...rest
    } = row;
    return {
      ...rest,
      priceBasis: row.priceBasis as PriceBasis | null,
      priceConfidence: row.priceConfidence as ConfidenceLevel | null,
      promo:
        promoPriceMinor !== null && promoEndsOn !== null && promoEndsOn >= today
          ? {
              priceMinor: promoPriceMinor,
              endsOn: promoEndsOn,
              note: promoNote,
            }
          : null,
      priceTiers: tierRows
        .filter((t) => t.courseId === row.id)
        .map((t) => ({ fromWeeks: t.fromWeeks, priceMinor: t.priceMinor })),
      intakes: intakeRows
        .filter((i) => i.courseId === row.id)
        .map((i) => ({
          startsOn: i.startsOn,
          endsOn: i.endsOn,
          placesNote: i.placesNote,
        })),
      requirements: {
        noteEn: requirementsNoteEn,
        noteAr: requirementsNoteAr,
        requiresPlacementTest,
        documents: requiredDocuments,
      },
    } satisfies CourseSummary;
  });
}

/** A school's published accommodation, in a stable display order. */
async function selectPublishedAccommodations(
  schoolId: string,
): Promise<AccommodationSummary[]> {
  const rows = await db()
    .select(ACCOMMODATION_SUMMARY_COLUMNS)
    .from(accommodations)
    .where(
      and(
        eq(accommodations.schoolId, schoolId),
        eq(accommodations.status, PUBLISHED),
      ),
    )
    .orderBy(accommodations.name, accommodations.id);

  return rows.map((row) => ({
    ...row,
    priceBasis: row.priceBasis as PriceBasis | null,
    priceConfidence: row.priceConfidence as ConfidenceLevel | null,
  })) satisfies AccommodationSummary[];
}

/**
 * Rejects a slug that cannot name anything: empty, over-long, or containing a
 * NUL byte. Postgres cannot store 0x00 in a text value and raises an error for
 * it, which would surface as a 500 for what is a caller mistake, so it is
 * refused here as a validation failure instead. (A `%00` in a URL reaches the
 * service already decoded, so this is where it is caught.)
 */
function requireSlug(value: string, label: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw validationFailed(`${label} slug is required`);
  }
  if (value.length > MAX_SLUG_LENGTH) {
    throw validationFailed(
      `${label} slug must be at most ${MAX_SLUG_LENGTH} characters`,
    );
  }
  if (value.includes("\0")) {
    throw validationFailed(`${label} slug contains an invalid character`);
  }
}

export class SchoolSearchService {
  /**
   * Search for published schools with optional filters.
   * Returns exactly ONE row per school, and only schools that have at least
   * one published course. The same WHERE clause drives both the count query
   * and the data query, so `totalItems` always equals the number of rows you
   * get when paging through all results.
   *
   * Price handling: a school may offer courses in several currencies. There
   * is no exchange-rate service, so amounts are never compared or aggregated
   * across currencies. `prices` lists the lowest published price PER CURRENCY
   * over ALL of the school's published courses, sorted by currency code.
   *
   * @param actor  Who is making the request. The public school catalogue is
   *               deliberately readable by anonymous visitors — school and
   *               course listings are marketing content that must be visible
   *               before a user registers. Only `published`/`active` records
   *               are ever returned, so no privileged data leaks to anonymous
   *               callers. Draft/archived content requires an authenticated
   *               school/admin surface, which is not this endpoint.
   */
  async search(
    actor: Actor,
    params: unknown,
  ): Promise<PaginatedResult<SchoolSearchResult>> {
    // Public catalogue: anonymous access is allowed by design — see the
    // rationale on this method's doc comment. No ownership check applies
    // because only `published` records are ever returned here.
    void actor;

    const parsed = this.validateParams(params);

    const pageSize = parsed.pageSize;
    const page = parsed.page;
    const offset = (page - 1) * pageSize;

    const whereClause = and(...buildSchoolConditions(parsed));
    const orderBy = buildOrderBy(parsed);

    // Count: one row per qualifying school.
    const countResult = await db()
      .select({ count: sql<number>`count(*)` })
      .from(schools)
      .where(whereClause);

    const totalItems = Number(countResult[0]?.count ?? 0);
    const totalPages = Math.ceil(totalItems / pageSize);

    if (totalItems === 0) {
      return {
        data: [],
        pagination: {
          currentPage: page,
          totalPages: 0,
          totalItems: 0,
          itemsPerPage: pageSize,
        },
      };
    }

    const data = await selectSchoolResults(
      whereClause,
      orderBy,
      { limit: pageSize, offset },
      priceFocusConditions(parsed),
    );

    return {
      data,
      pagination: {
        currentPage: page,
        totalPages,
        totalItems,
        itemsPerPage: pageSize,
      },
    };
  }

  /**
   * The published, listable schools among `ids`, in the order given.
   *
   * For callers that already hold a list of schools (the shortlist comparison)
   * and need them in the search-result shape. The same visibility rule as
   * `search` applies: a school that has since been unpublished, or has no
   * published course left, is simply absent rather than an error, because
   * the caller's list may be older than the catalogue.
   */
  async byIds(actor: Actor, ids: string[]): Promise<SchoolSearchResult[]> {
    // Public catalogue, as for `search`.
    void actor;
    if (ids.length === 0) return [];

    const where = and(
      ...buildSchoolConditions(this.validateParams({})),
      inArray(schools.id, ids),
    );
    const rows = await selectSchoolResults(where, [sql`${schools.id}`], {
      limit: ids.length,
      offset: 0,
    });

    const position = new Map(ids.map((id, index) => [id, index]));
    return rows.sort(
      (a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0),
    );
  }

  /**
   * Get detailed information about a specific school by its slug.
   * Only returns published schools with their published courses.
   *
   * @param actor  Who is making the request. Same rationale as `search`:
   *               published school pages are public catalogue content, so an
   *               anonymous Actor is allowed. Draft/archived schools return
   *               404 regardless of Actor here; privileged access will live
   *               on dedicated school/admin surfaces.
   */
  async getBySlug(actor: Actor, slug: string): Promise<SchoolDetailResult> {
    // Public catalogue: any Actor (including anonymous) may read it.
    void actor;

    requireSlug(slug, "School");

    const school = await selectPublishedSchoolBySlug(slug);
    if (!school) {
      throw notFound(`School "${slug}" not found`);
    }

    const [courseResults, accommodationResults, derivedBySchool] =
      await Promise.all([
        selectPublishedCourses(school.id),
        selectPublishedAccommodations(school.id),
        // The SAME query that builds these fields for a search result, so a
        // school's page and its card cannot disagree about what "minimum
        // level" or "ages" mean.
        fetchCourseSummariesBySchool([school.id]),
      ]);
    const derived = derivedBySchool.get(school.id);

    // Gallery, ordered for display. `position` is deliberately not unique per
    // school (reordering would be impossible if it were), so `id` breaks ties
    // and keeps the order stable between requests.
    const imageResults = await db()
      .select({
        id: schoolImages.id,
        url: schoolImages.url,
        alt: schoolImages.alt,
        caption: schoolImages.caption,
        position: schoolImages.position,
      })
      .from(schoolImages)
      .where(eq(schoolImages.schoolId, school.id))
      .orderBy(schoolImages.position, schoolImages.id);

    const [accreditationRows, faqRows, sourceRows] = await Promise.all([
      db()
        .select()
        .from(schoolAccreditations)
        .where(eq(schoolAccreditations.schoolId, school.id))
        .orderBy(schoolAccreditations.body, schoolAccreditations.kind),
      db()
        .select()
        .from(schoolFaqs)
        .where(eq(schoolFaqs.schoolId, school.id))
        .orderBy(schoolFaqs.position, schoolFaqs.id),
      db()
        .select()
        .from(schoolSources)
        .where(eq(schoolSources.schoolId, school.id))
        .orderBy(schoolSources.label, schoolSources.url),
    ]);

    return {
      id: school.id,
      slug: school.slug,
      name: school.name,
      description: school.description,
      websiteUrl: school.websiteUrl,
      city: toCityRef(school),
      country: toCountryRef(school),
      summary: school.summary,
      accreditations: school.accreditations ?? [],
      yearFounded: school.yearFounded,
      coverImageUrl: school.coverImageUrl,
      coverImageAlt: school.coverImageAlt,
      summaryAr: school.summaryAr,
      descriptionAr: school.descriptionAr,
      partnerStatus: school.partnerStatus as PartnerStatus,
      sourceUrl: school.sourceUrl,
      checkedOn: school.checkedOn,
      confidence: school.confidence as ConfidenceLevel | null,
      address: {
        text: school.addressText,
        mapUrl: school.mapUrl,
        latitude: school.latitude === null ? null : Number(school.latitude),
        longitude: school.longitude === null ? null : Number(school.longitude),
      },
      contact: {
        email: school.contactEmail,
        phone: school.contactPhone,
        note: school.contactNote,
      },
      accreditationRecords: accreditationRows.map((a) => ({
        body: a.body,
        kind: a.kind as AccreditationKind,
        registrationNumber: a.registrationNumber,
        registerUrl: a.registerUrl,
        registerShows: a.registerShows,
        checkedOn: a.checkedOn,
        confidence: a.confidence as ConfidenceLevel,
      })),
      faqs: faqRows.map((f) => ({
        question: { en: f.questionEn, ar: f.questionAr },
        answer: { en: f.answerEn, ar: f.answerAr },
      })),
      sources: sourceRows.map((x) => ({
        label: x.label,
        url: x.url,
        kind: x.kind,
        retrievedOn: x.retrievedOn,
      })),
      // Derived from the courses already fetched above — no second query, and
      // the same rule as search: one entry per currency and unit, never a
      // comparison between them.
      prices: lowestPerCurrencyAndUnit(courseResults),
      // A school with no published course has nothing to summarise: no types,
      // no limits, and no length. (`minEntryLevel: null` there is not "open to
      // all levels"; the page has no courses to describe.)
      courseTypes: derived?.courseTypes ?? [],
      lessonsPerWeek: derived?.lessonsPerWeek ?? null,
      minEntryLevel: derived?.minEntryLevel ?? null,
      ageRange: derived?.ageRange ?? null,
      weeks: derived?.weeks ?? null,
      // Each select lists exactly the fields of its DTO, so there is no
      // `.map()` renaming anything; `satisfies` at each select keeps the
      // guarantee: if a column is dropped from the query or added to the DTO,
      // that stops compiling.
      images: imageResults satisfies SchoolImage[],
      courses: courseResults,
      accommodations: accommodationResults,
    };
  }

  /**
   * One published course of a published school, with the context a course
   * page needs.
   *
   * Public catalogue, like `getBySlug`: any Actor, anonymous included. It is
   * 404 — never 403, never a leak of which half was wrong — when the school is
   * not published, the course is not published, or the course belongs to a
   * different school: the course is looked up among THIS school's published
   * courses, so a slug from another school simply is not there.
   */
  async getCourse(
    actor: Actor,
    schoolSlug: string,
    courseSlug: string,
  ): Promise<CourseDetailResult> {
    // Public catalogue: any Actor (including anonymous) may read it.
    void actor;

    requireSlug(schoolSlug, "School");
    requireSlug(courseSlug, "Course");

    const school = await selectPublishedSchoolBySlug(schoolSlug);
    if (!school) {
      throw notFound(`Course "${courseSlug}" not found`);
    }

    const [publishedCourses, accommodationResults] = await Promise.all([
      selectPublishedCourses(school.id),
      selectPublishedAccommodations(school.id),
    ]);

    const course = publishedCourses.find((c) => c.slug === courseSlug);
    if (!course) {
      throw notFound(`Course "${courseSlug}" not found`);
    }

    return {
      course,
      school: {
        id: school.id,
        slug: school.slug,
        name: school.name,
        city: toCityRef(school),
        country: toCountryRef(school),
        accreditations: school.accreditations ?? [],
        coverImageUrl: school.coverImageUrl,
        coverImageAlt: school.coverImageAlt,
        partnerStatus: school.partnerStatus as PartnerStatus,
        checkedOn: school.checkedOn,
        summary: school.summary,
        summaryAr: school.summaryAr,
      },
      accommodations: accommodationResults,
      // Whole summaries, so the course page can draw a sibling as a card with
      // its facts and price. They are the same rows `getBySlug` lists.
      otherCourses: publishedCourses.filter((c) => c.id !== course.id),
    };
  }

  private validateParams(params: unknown): SchoolSearchQuery {
    try {
      return schoolSearchParamsSchema.parse(params);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const messages = error.issues
          .map(
            (issue: z.ZodIssue) => `${issue.path.join(".")}: ${issue.message}`,
          )
          .join("; ");
        throw validationFailed(`Invalid search parameters: ${messages}`);
      }
      throw validationFailed("Invalid search parameters");
    }
  }
}
