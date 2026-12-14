import { and, asc, eq, sql } from "drizzle-orm";

import { type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { cities, countries, courses, schools } from "@/server/db/schema";
import { cityNameAr } from "@/server/domain/city-names-ar";
import { COURSE_TYPES, type PublicationStatus } from "@/server/domain/enums";

import type {
  CityOption,
  CountryOption,
  DestinationsResult,
} from "./destinations.types";

export type { CityOption, CountryOption, DestinationsResult };

const PUBLISHED = "published" satisfies PublicationStatus;

/**
 * A school is listable exactly when the search endpoint would return it:
 * published, and holding at least one published course.
 *
 * This predicate is duplicated in spirit by `SchoolSearchService`, and it MUST
 * agree with it. If it does not, the filter bar offers a city, the visitor
 * picks it, and the results page says "no schools found" — the control lies
 * about its own catalogue. The contract test asserts the two agree.
 */
const listableSchool = and(
  eq(schools.status, PUBLISHED),
  sql`exists (select 1 from ${courses}
               where ${eq(courses.schoolId, schools.id)}
                 and ${eq(courses.status, PUBLISHED)})`,
);

/**
 * The study destinations a visitor can filter by, and the currencies the
 * catalogue bills in.
 *
 * Exists as a service behind `/api/v1/destinations` rather than as a direct
 * database read inside a server component, because of the standing rule in
 * `CLAUDE.md`: a capability only reachable by rendering a page is a capability
 * the Android app cannot use.
 */
export class DestinationsService {
  /**
   * @param actor  Public catalogue content, so an anonymous Actor is allowed —
   *               the same rationale as `SchoolSearchService.search`. Only
   *               published records are counted, so nothing privileged leaks.
   */
  async list(actor: Actor): Promise<DestinationsResult> {
    void actor;

    const cityRows = await db()
      .select({
        id: cities.id,
        nameEn: cities.nameEn,
        nameAr: cities.nameAr,
        slug: cities.slug,
        countryCode: countries.code,
        countryNameEn: countries.nameEn,
        countryNameAr: countries.nameAr,
        countrySlug: countries.slug,
        schoolCount: sql<number>`(
          select count(*)::int from ${schools}
           where ${eq(schools.cityId, cities.id)}
             and ${listableSchool}
        )`.mapWith(Number),
      })
      .from(cities)
      .innerJoin(countries, eq(cities.countryCode, countries.code))
      .where(eq(countries.isStudyDestination, true))
      .orderBy(asc(countries.nameEn), asc(cities.nameEn), asc(cities.id));

    // Group cities under their country, preserving the query's ordering.
    const byCountry = new Map<string, CountryOption>();

    for (const row of cityRows) {
      // A city with no listable school is dropped rather than shown at zero.
      // An option that cannot return a result is not a filter, it is a dead
      // end the visitor has to discover by clicking it.
      if (row.schoolCount === 0) continue;

      const country = byCountry.get(row.countryCode) ?? {
        code: row.countryCode,
        nameEn: row.countryNameEn,
        nameAr: row.countryNameAr,
        slug: row.countrySlug,
        schoolCount: 0,
        cities: [] as CityOption[],
        currencies: [] as string[],
      };

      country.cities.push({
        id: row.id,
        nameEn: row.nameEn,
        nameAr: cityNameAr(row.slug, row.nameAr),
        slug: row.slug,
        schoolCount: row.schoolCount,
      });
      country.schoolCount += row.schoolCount;

      byCountry.set(row.countryCode, country);
    }

    const publishedCourse = and(eq(courses.status, PUBLISHED), listableSchool);

    const [currencyRows, courseTypeRows, countryCurrencyRows] =
      await Promise.all([
        db()
          .selectDistinct({ currency: courses.priceCurrency })
          .from(courses)
          .innerJoin(schools, eq(courses.schoolId, schools.id))
          .where(publishedCourse)
          .orderBy(asc(courses.priceCurrency)),
        db()
          .selectDistinct({ courseType: courses.courseType })
          .from(courses)
          .innerJoin(schools, eq(courses.schoolId, schools.id))
          .where(publishedCourse),
        // Which currencies each country's schools bill in, on the same
        // "published course of a listable school" rule as everything above.
        db()
          .selectDistinct({
            countryCode: cities.countryCode,
            currency: courses.priceCurrency,
          })
          .from(courses)
          .innerJoin(schools, eq(courses.schoolId, schools.id))
          .innerJoin(cities, eq(schools.cityId, cities.id))
          .where(publishedCourse)
          .orderBy(asc(cities.countryCode), asc(courses.priceCurrency)),
      ]);

    for (const row of countryCurrencyRows) {
      byCountry.get(row.countryCode)?.currencies.push(row.currency);
    }

    // Kept in `COURSE_TYPES` order rather than alphabetical, so a menu reads
    // General → Intensive → … the way the enum was deliberately ordered.
    const offered = new Set(courseTypeRows.map((r) => r.courseType));

    return {
      countries: [...byCountry.values()],
      currencies: currencyRows.map((r) => r.currency),
      courseTypes: COURSE_TYPES.filter((type) => offered.has(type)),
    };
  }
}
