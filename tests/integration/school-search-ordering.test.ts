import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { anonymousActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { cities, countries, courses, schools } from "@/server/db/schema";
import { SchoolSearchService } from "@/server/services/school-search.service";

/**
 * Ordering, LIKE-metacharacter handling, and the sort parameter.
 *
 * Three defects this covers:
 *
 * 1. `getBySlug` returned `courses` and `accommodations` with no `ORDER BY`.
 *    Postgres gives no ordering guarantee without one, so a detail page could
 *    reshuffle its own course list between two identical requests.
 *
 * 2. `ilike` received user input unescaped, so `%` and `_` acted as wildcards.
 *    `city=%` matched every city — a filter that silently does the opposite of
 *    filtering.
 *
 * 3. There was no `sort` parameter at all, while the filter bar offered one.
 *    Under a `.strict()` schema that is a hard 422, not a silent ignore.
 */

const service = new SchoolSearchService();
const actor = anonymousActor;

const fx = {
  country: "xc",
  cityId: randomUUID(),
  alpha: randomUUID(),
  beta: randomUUID(),
  percent: randomUUID(),
};

beforeAll(async () => {
  await db().insert(countries).values({
    code: fx.country,
    nameEn: "Ordering Test Country",
    nameAr: "بلد اختبار الترتيب",
    slug: "bk-order-country",
    isStudyDestination: true,
  });
  await db().insert(cities).values({
    id: fx.cityId,
    countryCode: fx.country,
    nameEn: "Ordering Test City",
    nameAr: "مدينة اختبار الترتيب",
    slug: "bk-order-city",
  });

  await db()
    .insert(schools)
    .values([
      {
        id: fx.alpha,
        slug: "bk-order-alpha",
        name: "BK Order Alpha",
        cityId: fx.cityId,
        accreditations: [],
        status: "published",
      },
      {
        id: fx.beta,
        slug: "bk-order-beta",
        name: "BK Order Beta",
        cityId: fx.cityId,
        accreditations: [],
        status: "published",
      },
      {
        // A literal percent sign in the name, so an escaped search can be
        // told apart from a wildcard one.
        id: fx.percent,
        slug: "bk-order-percent",
        name: "BK Order 100% English",
        cityId: fx.cityId,
        accreditations: [],
        status: "published",
      },
    ]);

  // Alpha: two GBP courses, cheapest 18000. Beta: one GBP course at 9000.
  // So by name Alpha sorts first, by price Beta does — the two orders differ,
  // which is what makes the sort assertions meaningful.
  await db()
    .insert(courses)
    .values([
      course(fx.alpha, "bk-order-a1", "Zulu Course", 35000, "GBP"),
      course(fx.alpha, "bk-order-a2", "Alpha Course", 18000, "GBP"),
      course(fx.beta, "bk-order-b1", "Beta Course", 9000, "GBP"),
      course(fx.percent, "bk-order-p1", "Percent Course", 50000, "GBP"),
    ]);
});

function course(
  schoolId: string,
  slug: string,
  name: string,
  priceAmountMinor: number,
  priceCurrency: string,
) {
  return {
    id: randomUUID(),
    schoolId,
    slug,
    name,
    courseType: "general_english" as const,
    minWeeks: 2,
    priceAmountMinor,
    priceCurrency,
    priceUnit: "per_week" as const,
    enrolmentFeeMinor: 0,
    status: "published" as const,
  };
}

afterAll(async () => {
  for (const id of [fx.alpha, fx.beta, fx.percent]) {
    await db().delete(courses).where(eq(courses.schoolId, id));
    await db().delete(schools).where(eq(schools.id, id));
  }
  await db().delete(cities).where(eq(cities.id, fx.cityId));
  await db().delete(countries).where(eq(countries.code, fx.country));
});

describe("child collection ordering", () => {
  it("returns a school's courses in a stable, declared order", async () => {
    const first = await service.getBySlug(actor, "bk-order-alpha");
    const second = await service.getBySlug(actor, "bk-order-alpha");

    expect(first.courses.length).toBe(2);
    expect(first.courses.map((c) => c.slug)).toEqual(
      second.courses.map((c) => c.slug),
    );
    // Declared order is by name, so "Alpha Course" precedes "Zulu Course"
    // regardless of insertion order or what the planner feels like doing.
    expect(first.courses.map((c) => c.name)).toEqual([
      "Alpha Course",
      "Zulu Course",
    ]);
  });
});

describe("LIKE metacharacters in user input", () => {
  it("treats % in a name search as a literal, not a wildcard", async () => {
    const result = await service.search(actor, { name: "100%" });
    const slugs = result.data.map((s) => s.slug);

    expect(slugs).toContain("bk-order-percent");
    expect(slugs).not.toContain("bk-order-alpha");
    expect(slugs).not.toContain("bk-order-beta");
  });

  it("does not let a bare % name search match everything", async () => {
    const all = await service.search(actor, { pageSize: "50" });
    const wildcard = await service.search(actor, { name: "%", pageSize: "50" });

    expect(all.pagination.totalItems).toBeGreaterThan(1);
    expect(wildcard.pagination.totalItems).toBeLessThan(
      all.pagination.totalItems,
    );
    // Only the school with a literal % in its name.
    expect(wildcard.data.map((s) => s.slug)).toEqual(["bk-order-percent"]);
  });

  it("does not let a bare % city filter match every city", async () => {
    const result = await service.search(actor, { city: "%", pageSize: "50" });

    expect(result.pagination.totalItems).toBe(0);
  });

  it("treats _ as a literal in a city slug", async () => {
    // `_` matches any single character in LIKE. Unescaped, "bk_order-city"
    // would match "bk-order-city".
    const result = await service.search(actor, { city: "bk_order-city" });

    expect(result.pagination.totalItems).toBe(0);
  });
});

describe("sort parameter", () => {
  it("defaults to name order", async () => {
    const result = await service.search(actor, { name: "BK Order" });
    const names = result.data.map((s) => s.name);

    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("accepts an explicit name sort", async () => {
    const result = await service.search(actor, {
      name: "BK Order",
      sort: "name",
    });

    expect(result.data[0]?.slug).toBe("bk-order-percent");
  });

  it("sorts by lowest price ascending within one currency", async () => {
    const result = await service.search(actor, {
      name: "BK Order",
      sort: "price_asc",
      currency: "GBP",
    });

    // Beta 9000 < Alpha 18000 < Percent 50000.
    expect(result.data.map((s) => s.slug)).toEqual([
      "bk-order-beta",
      "bk-order-alpha",
      "bk-order-percent",
    ]);
  });

  it("sorts by lowest price descending within one currency", async () => {
    const result = await service.search(actor, {
      name: "BK Order",
      sort: "price_desc",
      currency: "GBP",
    });

    expect(result.data.map((s) => s.slug)).toEqual([
      "bk-order-percent",
      "bk-order-alpha",
      "bk-order-beta",
    ]);
  });

  it("refuses a price sort without a currency", async () => {
    // Sorting by price across currencies is the same incomparability as
    // filtering by price across them: 9000 pence and 9000 halalas do not
    // belong on one axis. The parameter must be rejected, not guessed at.
    await expect(service.search(actor, { sort: "price_asc" })).rejects.toThrow(
      /currency/,
    );
  });

  it("rejects an unknown sort value", async () => {
    await expect(
      service.search(actor, { sort: "cheapest-ish" }),
    ).rejects.toThrow();
  });
});
