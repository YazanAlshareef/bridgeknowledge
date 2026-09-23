import { and, eq, gte, ilike, inArray, lte, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import {
  schools,
  courses,
  cities,
  countries,
  accommodations,
} from "@/server/db/schema";
import type { CourseType, PublicationStatus } from "@/server/domain/enums";
import { COURSE_TYPES } from "@/server/domain/enums";
import { type Actor } from "@/server/auth/context";
import { notFound, validationFailed } from "@/server/errors";
import { z } from "zod";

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

const schoolSearchParamsSchema = z
  .object({
    page: z.coerce.number().int().min(1).max(MAX_PAGES).default(1),
    pageSize: z.coerce.number().int().min(MIN_PAGE_SIZE).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    name: z.string().min(1).max(200).optional(),
    country: z.string().length(2).optional(),
    city: z.string().min(1).max(100).optional(),
    courseType: z.enum(COURSE_TYPES).optional(),
    minPrice: z.coerce.number().int().min(0).max(MAX_PRICE_MINOR).optional(),
    maxPrice: z.coerce.number().int().min(0).max(MAX_PRICE_MINOR).optional(),
    currency: z.string().length(3).optional(),
    minDuration: z.coerce.number().int().min(1).max(MAX_DURATION_WEEKS).optional(),
    maxDuration: z.coerce.number().int().min(1).max(MAX_DURATION_WEEKS).optional(),
  })
  .strict()
  .refine((p) => (p.minPrice === undefined && p.maxPrice === undefined) || p.currency !== undefined, {
    message: "currency is required when minPrice or maxPrice is provided",
    path: ["currency"],
  });

type SchoolSearchQuery = z.infer<typeof schoolSearchParamsSchema>;

export interface SchoolSearchResult {
  id: string;
  slug: string;
  name: string;
  city: {
    id: string;
    nameEn: string | null;
    nameAr: string | null;
    slug: string;
  };
  country: {
    code: string;
    nameEn: string;
    nameAr: string | null;
    slug: string;
  };
  summary: string | null;
  accreditations: string[];
  yearFounded: number | null;
  /** Lowest price among active courses (in minor units) */
  lowestPriceMinor: number | null;
  priceCurrency: string | null;
  /** Number of active courses */
  activeCourseCount: number;
}

export interface SchoolDetailResult {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  websiteUrl: string | null;
  city: {
    id: string;
    nameEn: string | null;
    nameAr: string | null;
    slug: string;
  };
  country: {
    code: string;
    nameEn: string;
    nameAr: string | null;
    slug: string;
  };
  summary: string | null;
  accreditations: string[];
  yearFounded: number | null;
  courses: Array<{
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
  }>;
  accommodations: Array<{
    id: string;
    name: string;
    accommodationType: string;
    description: string | null;
    priceAmountMinor: number;
    priceCurrency: string;
    priceUnit: string;
    isFemaleOnly: boolean;
    isMaleOnly: boolean;
  }>;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
  };
}

export class SchoolSearchService {
  /**
   * Search for published schools with optional filters.
   * Returns only schools with at least one published course.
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

    // Validate and parse parameters
    const parsed = this.validateParams(params);

    const pageSize = parsed.pageSize;
    const page = parsed.page;
    const offset = (page - 1) * pageSize;

    // Build WHERE conditions for published schools
    const whereConditions = [eq(schools.status, "published" as PublicationStatus)];

    // Name filter
    if (parsed.name) {
      whereConditions.push(ilike(schools.name, `%${parsed.name}%`));
    }

    // Country filter (join through cities)
    if (parsed.country) {
      const countryCondition = eq(countries.code, parsed.country.toLowerCase());
      const cityCountryJoin = eq(cities.countryCode, countries.code);
      const schoolCityJoin = eq(schools.cityId, cities.id);

      const countrySchools = await db()
        .select({ schoolId: schools.id })
        .from(schools)
        .innerJoin(cities, schoolCityJoin)
        .innerJoin(countries, cityCountryJoin)
        .where(countryCondition);

      if (countrySchools.length === 0) {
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

      whereConditions.push(
        inArray(
          schools.id,
          countrySchools.map((s) => s.schoolId),
        ),
      );
    }

    // City filter (by slug)
    if (parsed.city) {
      const cityCondition = ilike(cities.slug, parsed.city.toLowerCase());
      const schoolCityJoin = eq(schools.cityId, cities.id);

      const citySchools = await db()
        .select({ schoolId: schools.id })
        .from(schools)
        .innerJoin(cities, schoolCityJoin)
        .where(cityCondition);

      if (citySchools.length === 0) {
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

      whereConditions.push(
        inArray(
          schools.id,
          citySchools.map((s) => s.schoolId),
        ),
      );
    }

    // Course type filter - requires joining with courses.
    // `courseType` is validated against the canonical COURSE_TYPES enum by Zod,
    // so it is safe to compare directly against the Postgres enum column.
    let courseFilteredSchoolIds: string[] | undefined;
    if (parsed.courseType) {
      const courseCondition = and(
        eq(courses.status, "published" as PublicationStatus),
        eq(courses.courseType, parsed.courseType satisfies CourseType),
      );

      const courseSchools = await db()
        .selectDistinct({ schoolId: courses.schoolId })
        .from(courses)
        .where(courseCondition);

      if (courseSchools.length === 0) {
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

      courseFilteredSchoolIds = courseSchools.map((c) => c.schoolId);
    }

    // Price filter - requires checking courses table for matching prices
    let priceFilteredSchoolIds: string[] | undefined;
    if (parsed.minPrice !== undefined || parsed.maxPrice !== undefined) {
      const priceConditions = [
        eq(courses.status, "published" as PublicationStatus),
      ];

      if (parsed.currency) {
        priceConditions.push(eq(courses.priceCurrency, parsed.currency.toUpperCase()));
      }

      if (parsed.minPrice !== undefined) {
        priceConditions.push(gte(courses.priceAmountMinor, parsed.minPrice));
      }

      if (parsed.maxPrice !== undefined) {
        priceConditions.push(lte(courses.priceAmountMinor, parsed.maxPrice));
      }

      const priceSchools = await db()
        .selectDistinct({ schoolId: courses.schoolId })
        .from(courses)
        .where(and(...priceConditions));

      if (priceSchools.length === 0) {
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

      priceFilteredSchoolIds = priceSchools.map((c) => c.schoolId);
    }

    // Duration filter - check courses minWeeks/maxWeeks
    let durationFilteredSchoolIds: string[] | undefined;
    if (parsed.minDuration !== undefined || parsed.maxDuration !== undefined) {
      const durationConditions = [
        eq(courses.status, "published" as PublicationStatus),
      ];

      if (parsed.minDuration !== undefined) {
        // School matches if it has courses where maxWeeks >= minDuration
        // (the course can accommodate the minimum duration requested)
        durationConditions.push(
          sql`${courses.maxWeeks} IS NULL OR ${courses.maxWeeks} >= ${parsed.minDuration}`,
        );
      }

      if (parsed.maxDuration !== undefined) {
        // School matches if it has courses where minWeeks <= maxDuration
        durationConditions.push(
          sql`${courses.minWeeks} <= ${parsed.maxDuration}`,
        );
      }

      const durationSchools = await db()
        .selectDistinct({ schoolId: courses.schoolId })
        .from(courses)
        .where(and(...durationConditions));

      if (durationSchools.length === 0) {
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

      durationFilteredSchoolIds = durationSchools.map((c) => c.schoolId);
    }

    // Combine all ID-based filters
    const allSchoolIds = [
      courseFilteredSchoolIds,
      priceFilteredSchoolIds,
      durationFilteredSchoolIds,
    ]
      .filter((ids): ids is string[] => ids !== undefined)
      .reduce((acc, ids) => acc.filter((id) => ids.includes(id)), [] as string[]);

    // If we have combined filters that result in no schools, return early
    if (
      (courseFilteredSchoolIds || priceFilteredSchoolIds || durationFilteredSchoolIds) &&
      allSchoolIds.length === 0
    ) {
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

    // Add combined ID filter to WHERE conditions
    if (allSchoolIds.length > 0) {
      whereConditions.push(inArray(schools.id, allSchoolIds));
    }

    // Get total count
    const countResult = await db()
      .select({ count: sql<number>`count(*)` })
      .from(schools)
      .where(and(...whereConditions));

    const totalItems = Number(countResult[0]?.count ?? 0);
    const totalPages = Math.ceil(totalItems / pageSize);

    // Fetch schools with related data and aggregated course info
    const schoolResults = await db()
      .select({
        id: schools.id,
        slug: schools.slug,
        name: schools.name,
        summary: schools.summary,
        accreditations: schools.accreditations,
        yearFounded: schools.yearFounded,
        cityId: schools.cityId,
        countryCode: cities.countryCode,
        cityNameEn: cities.nameEn,
        cityNameAr: cities.nameAr,
        citySlug: cities.slug,
        countryNameEn: countries.nameEn,
        countryNameAr: countries.nameAr,
        countrySlug: countries.slug,
        // Aggregated course data
        lowestPriceMinor: sql<number>`min(${courses.priceAmountMinor})`.mapWith(Number),
        priceCurrency: courses.priceCurrency,
        activeCourseCount: sql<number>`count(${courses.id})`.mapWith(Number),
      })
      .from(schools)
      .innerJoin(cities, eq(schools.cityId, cities.id))
      .innerJoin(countries, eq(cities.countryCode, countries.code))
      .innerJoin(courses, and(eq(courses.schoolId, schools.id), eq(courses.status, "published" as PublicationStatus)))
      .where(and(...whereConditions))
      .groupBy(
        schools.id,
        schools.slug,
        schools.name,
        schools.summary,
        schools.accreditations,
        schools.yearFounded,
        schools.cityId,
        cities.countryCode,
        cities.nameEn,
        cities.nameAr,
        cities.slug,
        countries.nameEn,
        countries.nameAr,
        countries.slug,
        courses.priceCurrency,
      )
      .limit(pageSize)
      .offset(offset);

    // Transform results
    const data: SchoolSearchResult[] = schoolResults.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      city: {
        id: row.cityId,
        nameEn: row.cityNameEn,
        nameAr: row.cityNameAr,
        slug: row.citySlug,
      },
      country: {
        code: row.countryCode,
        nameEn: row.countryNameEn,
        nameAr: row.countryNameAr,
        slug: row.countrySlug,
      },
      summary: row.summary,
      accreditations: row.accreditations ?? [],
      yearFounded: row.yearFounded,
      lowestPriceMinor: row.lowestPriceMinor,
      priceCurrency: row.priceCurrency,
      activeCourseCount: Number(row.activeCourseCount),
    }));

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

    if (!slug || slug.trim().length === 0) {
      throw validationFailed("School slug is required");
    }

    // Fetch school with city and country
    const schoolResult = await db()
      .select({
        id: schools.id,
        slug: schools.slug,
        name: schools.name,
        description: schools.description,
        websiteUrl: schools.websiteUrl,
        summary: schools.summary,
        accreditations: schools.accreditations,
        yearFounded: schools.yearFounded,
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
      .where(and(eq(schools.slug, slug), eq(schools.status, "published" as PublicationStatus)))
      .limit(1);

    if (schoolResult.length === 0) {
      throw notFound(`School "${slug}" not found`);
    }

    const school = schoolResult[0];

    // Fetch published courses for this school
    const courseResults = await db()
      .select({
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
      })
      .from(courses)
      .where(
        and(
          eq(courses.schoolId, school.id),
          eq(courses.status, "published" as PublicationStatus),
        ),
      );

    // Fetch published accommodations for this school
    const accommodationResults = await db()
      .select({
        id: accommodations.id,
        name: accommodations.name,
        accommodationType: accommodations.accommodationType,
        description: accommodations.description,
        priceAmountMinor: accommodations.priceAmountMinor,
        priceCurrency: accommodations.priceCurrency,
        priceUnit: accommodations.priceUnit,
        isFemaleOnly: accommodations.isFemaleOnly,
        isMaleOnly: accommodations.isMaleOnly,
      })
      .from(accommodations)
      .where(
        and(
          eq(accommodations.schoolId, school.id),
          eq(accommodations.status, "published" as PublicationStatus),
        ),
      );

    return {
      id: school.id,
      slug: school.slug,
      name: school.name,
      description: school.description,
      websiteUrl: school.websiteUrl,
      city: {
        id: school.cityId,
        nameEn: school.cityNameEn,
        nameAr: school.cityNameAr,
        slug: school.citySlug,
      },
      country: {
        code: school.countryCode,
        nameEn: school.countryNameEn,
        nameAr: school.countryNameAr,
        slug: school.countrySlug,
      },
      summary: school.summary,
      accreditations: school.accreditations ?? [],
      yearFounded: school.yearFounded,
      courses: courseResults.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        courseType: c.courseType,
        description: c.description,
        lessonsPerWeek: c.lessonsPerWeek,
        minWeeks: c.minWeeks,
        maxWeeks: c.maxWeeks,
        minAge: c.minAge,
        maxAge: c.maxAge,
        minEnglishLevel: c.minEnglishLevel,
        priceAmountMinor: c.priceAmountMinor,
        priceCurrency: c.priceCurrency,
        priceUnit: c.priceUnit,
        enrolmentFeeMinor: c.enrolmentFeeMinor,
      })),
      accommodations: accommodationResults.map((a) => ({
        id: a.id,
        name: a.name,
        accommodationType: a.accommodationType,
        description: a.description,
        priceAmountMinor: a.priceAmountMinor,
        priceCurrency: a.priceCurrency,
        priceUnit: a.priceUnit,
        isFemaleOnly: a.isFemaleOnly,
        isMaleOnly: a.isMaleOnly,
      })),
    };
  }

  private validateParams(params: unknown): SchoolSearchQuery {
    try {
      return schoolSearchParamsSchema.parse(params);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const messages = error.issues
          .map((issue: z.ZodIssue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; ");
        throw validationFailed(`Invalid search parameters: ${messages}`);
      }
      throw validationFailed("Invalid search parameters");
    }
  }
}
