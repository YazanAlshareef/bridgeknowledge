import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { anonymousActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { cities, countries, courses, schools } from "@/server/db/schema";
import { PRICE_UNITS } from "@/server/domain/enums";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";

/**
 * The optional `priceUnit` filter.
 *
 * `minPrice` / `maxPrice` compare minor units, and 15000 pence "per course" is
 * not a weekly budget. Without a unit a student who asks for "at most 300 a
 * week" is shown a school whose only cheap course is a 10-week package. With
 * `priceUnit` the bounds, the price sort and the unit all apply to the SAME
 * course, inside the one EXISTS.
 *
 * Everything is scoped to one fixture country (`country=xu`) so the assertions
 * are about these schools and not about whatever else is in the database.
 */

const service = new SchoolSearchService();
const actor = anonymousActor;

const COUNTRY = "xu";
const ids = {
  city: randomUUID(),
  weekly: randomUUID(),
  packaged: randomUUID(),
  mixed: randomUUID(),
  split: randomUUID(),
  draftOnly: randomUUID(),
  nightly: randomUUID(),
};

type CourseInsert = typeof courses.$inferInsert;

function course(
  schoolId: string,
  slug: string,
  overrides: Partial<CourseInsert> = {},
): CourseInsert {
  return {
    id: randomUUID(),
    schoolId,
    slug,
    name: slug,
    courseType: "general_english",
    minWeeks: 1,
    priceAmountMinor: 20000,
    priceCurrency: "GBP",
    priceUnit: "per_week",
    enrolmentFeeMinor: 0,
    status: "published",
    ...overrides,
  };
}

function school(id: string, slug: string) {
  return {
    id,
    slug,
    name: `BK Unit ${slug}`,
    cityId: ids.city,
    accreditations: [],
    status: "published",
  } as typeof schools.$inferInsert;
}

async function slugs(params: Record<string, string>) {
  const result = await service.search(actor, { country: COUNTRY, ...params });
  return result.data.map((s) => s.slug);
}

async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  return error as AppError;
}

beforeAll(async () => {
  await db().insert(countries).values({
    code: COUNTRY,
    nameEn: "BK Unit Country",
    nameAr: "بلد اختبار الوحدة",
    slug: "bk-unit-country",
    isStudyDestination: true,
  });
  await db().insert(cities).values({
    id: ids.city,
    countryCode: COUNTRY,
    nameEn: "BK Unit City",
    nameAr: "مدينة اختبار الوحدة",
    slug: "bk-unit-city",
  });
  await db()
    .insert(schools)
    .values([
      school(ids.weekly, "weekly"),
      school(ids.packaged, "packaged"),
      school(ids.mixed, "mixed"),
      school(ids.split, "split"),
      school(ids.draftOnly, "draft-only"),
      school(ids.nightly, "nightly"),
    ]);
  await db()
    .insert(courses)
    .values([
      // 200.00 a week.
      course(ids.weekly, "w", { priceAmountMinor: 20000 }),
      // 150.00 for the whole course: cheap in minor units, not a weekly price.
      course(ids.packaged, "p", {
        priceAmountMinor: 15000,
        priceUnit: "per_course",
      }),
      // 400.00 a week AND a 100.00 package. Its lowest amount overall is the
      // package; its lowest WEEKLY amount is 400.00.
      course(ids.mixed, "w", { priceAmountMinor: 40000 }),
      course(ids.mixed, "p", {
        priceAmountMinor: 10000,
        priceUnit: "per_course",
      }),
      // Two courses, each satisfying only half of a combined criterion: the
      // weekly one is expensive, the cheap one is a package.
      course(ids.split, "w", { priceAmountMinor: 90000 }),
      course(ids.split, "p", {
        priceAmountMinor: 1000,
        priceUnit: "per_course",
      }),
      // A DRAFT weekly course at 50.00 must not satisfy anything.
      course(ids.draftOnly, "d", {
        priceAmountMinor: 5000,
        status: "draft",
      }),
      course(ids.draftOnly, "p", {
        priceAmountMinor: 60000,
        priceUnit: "per_course",
      }),
      // A different unit again.
      course(ids.nightly, "n", {
        priceAmountMinor: 8000,
        priceUnit: "per_night",
      }),
    ]);
});

afterAll(async () => {
  const schoolIds = Object.values(ids).filter((id) => id !== ids.city);
  await db().delete(courses).where(inArray(courses.schoolId, schoolIds));
  await db().delete(schools).where(inArray(schools.id, schoolIds));
  await db().delete(cities).where(eq(cities.id, ids.city));
  await db().delete(countries).where(eq(countries.code, COUNTRY));
});

describe("priceUnit with a price bound", () => {
  it("is unchanged when absent: the bound matches any unit", async () => {
    // Pins the default. 150.00 per course, 100.00 per course and 80.00 per
    // night all pass a 300.00 ceiling when nobody said which unit the
    // ceiling is in.
    expect(
      (await slugs({ currency: "GBP", maxPrice: "30000" })).sort(),
    ).toEqual(["mixed", "nightly", "packaged", "split", "weekly"]);
  });

  it("maxPrice applies to courses priced in that unit only", async () => {
    expect(
      await slugs({
        currency: "GBP",
        maxPrice: "30000",
        priceUnit: "per_week",
      }),
    ).toEqual(["weekly"]);
  });

  it("excludes a school whose cheap course is in another unit", async () => {
    const found = await slugs({
      currency: "GBP",
      maxPrice: "30000",
      priceUnit: "per_week",
    });
    expect(found).not.toContain("packaged");
    // `mixed` has a 100.00 package, but its weekly course is 400.00.
    expect(found).not.toContain("mixed");
    // `split` has a 10.00 package, but its weekly course is 900.00.
    expect(found).not.toContain("split");
  });

  it("minPrice applies within the unit too", async () => {
    // The 100.00 and 10.00 packages would fail a 300.00 floor anyway; the
    // point is that the weekly courses are what is compared.
    expect(
      (
        await slugs({
          currency: "GBP",
          minPrice: "30000",
          priceUnit: "per_week",
        })
      ).sort(),
    ).toEqual(["mixed", "split"]);
  });

  it("needs ONE course to satisfy the unit and both bounds together", async () => {
    // `mixed`: weekly 400.00 is outside 100..300, the package at 100.00 is in
    // range but not weekly. Neither course alone qualifies.
    expect(
      await slugs({
        currency: "GBP",
        minPrice: "10000",
        maxPrice: "30000",
        priceUnit: "per_week",
      }),
    ).toEqual(["weekly"]);
    expect(
      (
        await slugs({
          currency: "GBP",
          minPrice: "10000",
          maxPrice: "30000",
        })
      ).sort(),
    ).toEqual(["mixed", "packaged", "weekly"].sort());
  });

  it("ignores a draft course in the requested unit", async () => {
    // The draft's weekly 50.00 is under any ceiling; it must not count.
    expect(
      await slugs({
        currency: "GBP",
        maxPrice: "10000",
        priceUnit: "per_week",
      }),
    ).toEqual([]);
    expect(await slugs({ priceUnit: "per_week" })).not.toContain("draft-only");
  });

  it("keeps the currency requirement for a price bound", async () => {
    const error = await failure(
      service.search(actor, {
        country: COUNTRY,
        maxPrice: "30000",
        priceUnit: "per_week",
      }),
    );
    expect(error.code).toBe("validation_failed");
    expect(error.publicMessage).toMatch(/currency/);
  });

  it("agrees with its own total when paged one at a time", async () => {
    const params = {
      country: COUNTRY,
      currency: "GBP",
      minPrice: "1",
      priceUnit: "per_week",
      pageSize: "1",
    };
    const first = await service.search(actor, params);
    expect(first.pagination.totalItems).toBe(3); // weekly, mixed, split
    expect(first.pagination.totalPages).toBe(3);

    const seen: string[] = [];
    for (let page = 1; page <= first.pagination.totalPages; page += 1) {
      const result = await service.search(actor, { ...params, page });
      seen.push(...result.data.map((s) => s.slug));
    }
    expect(new Set(seen).size).toBe(3);
  });
});

describe("priceUnit on its own", () => {
  it("restricts to schools with a published course in that unit", async () => {
    expect((await slugs({ priceUnit: "per_week" })).sort()).toEqual(
      ["mixed", "split", "weekly"].sort(),
    );
    expect((await slugs({ priceUnit: "per_course" })).sort()).toEqual(
      ["draft-only", "mixed", "packaged", "split"].sort(),
    );
    expect(await slugs({ priceUnit: "per_night" })).toEqual(["nightly"]);
  });

  it("combines with the other course criteria on one course", async () => {
    expect(
      await slugs({
        priceUnit: "per_week",
        currency: "SAR",
      }),
    ).toEqual([]);
  });
});

describe("priceUnit with a price sort", () => {
  it("orders by the lowest price in that unit, not the lowest overall", async () => {
    // Weekly lows: weekly 200.00, split 900.00, mixed 400.00.
    expect(
      await slugs({
        currency: "GBP",
        sort: "price_asc",
        priceUnit: "per_week",
      }),
    ).toEqual(["weekly", "mixed", "split"]);
    expect(
      await slugs({
        currency: "GBP",
        sort: "price_desc",
        priceUnit: "per_week",
      }),
    ).toEqual(["split", "mixed", "weekly"]);
  });

  it("without a unit, the sort still sees every unit (default unchanged)", async () => {
    // Overall lows in GBP: split 10.00, mixed 100.00, packaged 150.00,
    // weekly 200.00 ... so `mixed` sorts ahead of `weekly`, which is exactly
    // what the unit exists to prevent.
    const order = await slugs({ currency: "GBP", sort: "price_asc" });
    expect(order.indexOf("split")).toBeLessThan(order.indexOf("weekly"));
    expect(order.indexOf("mixed")).toBeLessThan(order.indexOf("weekly"));
  });

  it("still requires a currency to sort by price", async () => {
    const error = await failure(
      service.search(actor, {
        country: COUNTRY,
        sort: "price_asc",
        priceUnit: "per_week",
      }),
    );
    expect(error.code).toBe("validation_failed");
  });
});

describe("invalid priceUnit", () => {
  it.each([
    "per_month",
    "PER_WEEK",
    "week",
    "",
    " per_week",
    "per_week ",
    "per_week'; drop table courses; --",
    "per_week%00",
    "' or '1'='1",
  ])("is a validation failure: %j", async (value) => {
    const error = await failure(
      service.search(actor, { country: COUNTRY, priceUnit: value }),
    );
    expect(error.code).toBe("validation_failed");
    expect(error.publicMessage).toMatch(/priceUnit/);
  });

  it("rejects a repeated or non-string value rather than coercing it", async () => {
    for (const value of [["per_week", "per_course"], 1, null, {}]) {
      const error = await failure(
        service.search(actor, { country: COUNTRY, priceUnit: value }),
      );
      expect(error.code).toBe("validation_failed");
    }
  });

  it("accepts exactly the schema's price units", async () => {
    for (const unit of PRICE_UNITS) {
      await expect(
        service.search(actor, { country: COUNTRY, priceUnit: unit }),
      ).resolves.toBeDefined();
    }
  });

  it("leaves the catalogue intact after a hostile value", async () => {
    await failure(
      service.search(actor, {
        country: COUNTRY,
        priceUnit: "per_week'; delete from courses; --",
      }),
    );
    expect((await slugs({ priceUnit: "per_week" })).length).toBe(3);
  });
});
