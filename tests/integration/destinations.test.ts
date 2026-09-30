import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { anonymousActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { cities, countries, courses, schools } from "@/server/db/schema";
import { COURSE_TYPES } from "@/server/domain/enums";
import { DestinationsService } from "@/server/services/destinations.service";
import { SchoolSearchService } from "@/server/services/school-search.service";

/**
 * The destinations endpoint feeds the search page's filter controls, so its
 * one hard obligation is to AGREE WITH SEARCH.
 *
 * Every option it offers must return at least one school when a visitor picks
 * it. An option that returns nothing is not a filter — it is a dead end the
 * visitor only discovers by clicking. The agreement tests below are the point
 * of this file; the shape tests are incidental.
 */

const destinations = new DestinationsService();
const search = new SchoolSearchService();
const actor = anonymousActor;

const fx = {
  country: "xd",
  liveCityId: randomUUID(),
  emptyCityId: randomUUID(),
  draftOnlyCityId: randomUUID(),
  liveSchool: randomUUID(),
  draftSchool: randomUUID(),
  courselessSchool: randomUUID(),
};

beforeAll(async () => {
  await db().insert(countries).values({
    code: fx.country,
    nameEn: "Destinations Test Country",
    nameAr: "بلد اختبار الوجهات",
    slug: "bk-dest-country",
    isStudyDestination: true,
  });

  await db()
    .insert(cities)
    .values([
      {
        id: fx.liveCityId,
        countryCode: fx.country,
        nameEn: "Live City",
        nameAr: "مدينة نشطة",
        slug: "bk-dest-live",
      },
      {
        // No schools at all.
        id: fx.emptyCityId,
        countryCode: fx.country,
        nameEn: "Empty City",
        nameAr: "مدينة فارغة",
        slug: "bk-dest-empty",
      },
      {
        // Has schools, but none a visitor can reach.
        id: fx.draftOnlyCityId,
        countryCode: fx.country,
        nameEn: "Draft Only City",
        nameAr: "مدينة مسودة",
        slug: "bk-dest-draft",
      },
    ]);

  await db()
    .insert(schools)
    .values([
      {
        id: fx.liveSchool,
        slug: "bk-dest-live-school",
        name: "BK Destinations Live School",
        cityId: fx.liveCityId,
        accreditations: [],
        status: "published",
      },
      {
        id: fx.draftSchool,
        slug: "bk-dest-draft-school",
        name: "BK Destinations Draft School",
        cityId: fx.draftOnlyCityId,
        accreditations: [],
        status: "draft",
      },
      {
        // Published, but with no published course — search excludes it, so
        // destinations must too.
        id: fx.courselessSchool,
        slug: "bk-dest-courseless-school",
        name: "BK Destinations Courseless School",
        cityId: fx.draftOnlyCityId,
        accreditations: [],
        status: "published",
      },
    ]);

  await db()
    .insert(courses)
    .values([
      {
        id: randomUUID(),
        schoolId: fx.liveSchool,
        slug: "bk-dest-course",
        name: "Destinations Course",
        courseType: "general_english",
        minWeeks: 2,
        priceAmountMinor: 21000,
        priceCurrency: "GBP",
        priceUnit: "per_week",
        enrolmentFeeMinor: 0,
        status: "published",
      },
      {
        // A second billing currency at the same school, so a country can
        // report more than one.
        id: randomUUID(),
        schoolId: fx.liveSchool,
        slug: "bk-dest-course-sar",
        name: "Destinations Course (SAR)",
        courseType: "general_english",
        minWeeks: 2,
        priceAmountMinor: 90000,
        priceCurrency: "SAR",
        priceUnit: "per_week",
        enrolmentFeeMinor: 0,
        status: "published",
      },
      {
        // Draft course on the courseless school — still not reachable.
        id: randomUUID(),
        schoolId: fx.courselessSchool,
        slug: "bk-dest-draft-course",
        name: "Destinations Draft Course",
        courseType: "general_english",
        minWeeks: 2,
        priceAmountMinor: 9900,
        priceCurrency: "ZWL",
        priceUnit: "per_week",
        enrolmentFeeMinor: 0,
        status: "draft",
      },
    ]);
});

afterAll(async () => {
  for (const id of [fx.liveSchool, fx.draftSchool, fx.courselessSchool]) {
    await db().delete(courses).where(eq(courses.schoolId, id));
    await db().delete(schools).where(eq(schools.id, id));
  }
  for (const id of [fx.liveCityId, fx.emptyCityId, fx.draftOnlyCityId]) {
    await db().delete(cities).where(eq(cities.id, id));
  }
  await db().delete(countries).where(eq(countries.code, fx.country));
});

describe("destinations agree with search", () => {
  it("offers no city that search returns nothing for", async () => {
    const { countries: offered } = await destinations.list(actor);

    // The whole catalogue, not just the fixture — a real seeded city that
    // yields nothing would be just as broken.
    for (const country of offered) {
      for (const city of country.cities) {
        const result = await search.search(actor, {
          country: country.code,
          city: city.slug,
        });

        expect(
          result.pagination.totalItems,
          `destinations offers ${country.code}/${city.slug} but search returns nothing for it`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("reports a city's school count as the number search returns", async () => {
    const { countries: offered } = await destinations.list(actor);
    const country = offered.find((c) => c.code === fx.country);
    const city = country?.cities.find((c) => c.slug === "bk-dest-live");

    expect(city?.schoolCount).toBe(1);

    const result = await search.search(actor, {
      country: fx.country,
      city: "bk-dest-live",
    });
    expect(result.pagination.totalItems).toBe(city?.schoolCount);
  });

  it("offers no currency that search returns nothing for", async () => {
    const { currencies } = await destinations.list(actor);

    expect(currencies.length).toBeGreaterThan(0);

    for (const currency of currencies) {
      const result = await search.search(actor, { currency });
      expect(
        result.pagination.totalItems,
        `destinations offers ${currency} but no school bills in it`,
      ).toBeGreaterThan(0);
    }
  });

  it("offers no course type that search returns nothing for", async () => {
    // Feeds the homepage course cards, the header's Courses menu and the
    // filter bar — each would otherwise link a visitor to an empty result.
    const { courseTypes } = await destinations.list(actor);

    expect(courseTypes.length).toBeGreaterThan(0);

    for (const courseType of courseTypes) {
      const result = await search.search(actor, { courseType });
      expect(
        result.pagination.totalItems,
        `destinations offers ${courseType} but no school teaches it`,
      ).toBeGreaterThan(0);
    }
  });

  it("offers every course type that search can return", async () => {
    // The other direction: a course type with published schools must not be
    // missing from the menus, or those schools are unreachable by type.
    const { courseTypes } = await destinations.list(actor);

    for (const courseType of COURSE_TYPES) {
      if (courseTypes.includes(courseType)) continue;
      const result = await search.search(actor, { courseType });
      expect(
        result.pagination.totalItems,
        `${courseType} has schools but destinations does not offer it`,
      ).toBe(0);
    }
  });

  it("offers every currency a price sort could be asked for", async () => {
    // The filter bar's currency control is populated from this list, and a
    // price sort is rejected without a currency. If a billing currency were
    // missing here, its schools could never be sorted by price.
    const { currencies } = await destinations.list(actor);

    for (const currency of currencies) {
      const sorted = await search.search(actor, {
        sort: "price_asc",
        currency,
      });
      expect(sorted.data.length).toBeGreaterThan(0);
    }
  });
});

describe("destinations exclude what a visitor cannot reach", () => {
  it("drops a city whose only schools are drafts", async () => {
    const { countries: offered } = await destinations.list(actor);
    const country = offered.find((c) => c.code === fx.country);
    const slugs = country?.cities.map((c) => c.slug) ?? [];

    expect(slugs).not.toContain("bk-dest-draft");
  });

  it("drops a city with no schools at all", async () => {
    const { countries: offered } = await destinations.list(actor);
    const country = offered.find((c) => c.code === fx.country);

    expect(country?.cities.map((c) => c.slug)).not.toContain("bk-dest-empty");
  });

  it("does not offer a currency only a draft course is priced in", async () => {
    // ZWL appears exactly once in the fixture, on a draft course.
    const { currencies } = await destinations.list(actor);

    expect(currencies).not.toContain("ZWL");
  });

  it("counts a country as the sum of its listable cities", async () => {
    const { countries: offered } = await destinations.list(actor);
    const country = offered.find((c) => c.code === fx.country);

    expect(country?.schoolCount).toBe(1);
    expect(country?.cities).toHaveLength(1);
  });
});

describe("each country reports the currencies its schools bill in", () => {
  it("lists exactly the billing currencies of the country's published courses", async () => {
    const { countries: offered } = await destinations.list(actor);
    const country = offered.find((c) => c.code === fx.country);

    // GBP and SAR are published; ZWL is only on a draft course of a school no
    // visitor can reach.
    expect(country?.currencies).toEqual(["GBP", "SAR"]);
  });

  it("agrees with search: every (country, currency) pair returns a school", async () => {
    // The guided finder defaults its budget currency from this list. A pair
    // that returns nothing would put the visitor on "No schools found".
    const { countries: offered, currencies } = await destinations.list(actor);

    for (const country of offered) {
      expect(country.currencies.length).toBeGreaterThan(0);
      for (const currency of country.currencies) {
        expect(currencies).toContain(currency);
        const result = await search.search(actor, {
          country: country.code,
          currency,
          pageSize: 1,
        });
        expect(
          result.data.length,
          `${country.code} in ${currency}`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("does not list a currency the country has no listable course in", async () => {
    const { countries: offered } = await destinations.list(actor);
    for (const country of offered) {
      for (const currency of currencyUniverse(offered)) {
        if (country.currencies.includes(currency)) continue;
        const result = await search.search(actor, {
          country: country.code,
          currency,
          pageSize: 1,
        });
        expect(result.data, `${country.code} in ${currency}`).toHaveLength(0);
      }
    }
  });

  it("is sorted by currency code", async () => {
    const { countries: offered } = await destinations.list(actor);
    for (const country of offered) {
      expect(country.currencies).toEqual([...country.currencies].sort());
    }
  });
});

function currencyUniverse(offered: { currencies: string[] }[]): string[] {
  return [...new Set(offered.flatMap((c) => c.currencies))];
}
