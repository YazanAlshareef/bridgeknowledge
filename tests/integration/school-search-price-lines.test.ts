import { randomUUID } from "node:crypto";

import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { anonymousActor, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  cities,
  countries,
  courses,
  schools,
  shortlistItems,
  users,
} from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";
import { ShortlistService } from "@/server/services/shortlist.service";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

/**
 * The price lines on a result carry their UNIT, and agree with the filter.
 *
 * `prices` used to be the lowest amount per currency over every published
 * course whatever its `price_unit`, and the card labelled it "per week". A
 * school with a 100.00 whole-course package and a 400.00 weekly course showed
 * "from 100.00 / week" while the unit filter and the price sort both used the
 * 400.00. Now one line per (currency, unit), each saying what it is per; and
 * when `priceUnit` is in the query (with price bounds, the bounds too) the
 * lines are limited to the courses that query is about, so the card, the
 * filter and the sort cannot disagree.
 *
 * Everything is scoped to one fixture country (`country=xv`).
 */

const service = new SchoolSearchService();
const shortlist = new ShortlistService();
const actor = anonymousActor;

const COUNTRY = "xv";
const ids = {
  city: randomUUID(),
  mixed: randomUUID(),
  twoWeekly: randomUUID(),
  draftCheap: randomUUID(),
  packaged: randomUUID(),
  combo: randomUUID(),
  twoCurrencies: randomUUID(),
  user: randomUUID(),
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
    name: `BK Lines ${slug}`,
    cityId: ids.city,
    accreditations: [],
    status: "published",
  } as typeof schools.$inferInsert;
}

const userActor = (): Actor => ({
  kind: "user",
  userId: ids.user,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
});

async function find(
  params: Record<string, string>,
): Promise<SchoolSearchResult[]> {
  return (await service.search(actor, { country: COUNTRY, ...params })).data;
}

const bySlug = (rows: SchoolSearchResult[], slug: string) =>
  rows.find((row) => row.slug === slug);

beforeAll(async () => {
  await db().insert(countries).values({
    code: COUNTRY,
    nameEn: "BK Lines Country",
    nameAr: "بلد اختبار الأسعار",
    slug: "bk-lines-country",
    isStudyDestination: true,
  });
  await db().insert(cities).values({
    id: ids.city,
    countryCode: COUNTRY,
    nameEn: "BK Lines City",
    nameAr: "مدينة اختبار الأسعار",
    slug: "bk-lines-city",
  });
  await db()
    .insert(users)
    .values({
      id: ids.user,
      email: `lines-${ids.user}@example.test`,
      role: "student",
      status: "active",
    });
  await db()
    .insert(schools)
    .values([
      school(ids.mixed, "mixed"),
      school(ids.twoWeekly, "two-weekly"),
      school(ids.draftCheap, "draft-cheap"),
      school(ids.packaged, "packaged"),
      school(ids.combo, "combo"),
      school(ids.twoCurrencies, "two-currencies"),
    ]);
  await db()
    .insert(courses)
    .values([
      // 400.00 a week and a 100.00 package.
      course(ids.mixed, "w", { priceAmountMinor: 40000 }),
      course(ids.mixed, "p", {
        priceAmountMinor: 10000,
        priceUnit: "per_course",
      }),
      // Two weekly courses, 200.00 and 500.00.
      course(ids.twoWeekly, "a", { priceAmountMinor: 20000 }),
      course(ids.twoWeekly, "b", { priceAmountMinor: 50000 }),
      // A published weekly course at 700.00 and a DRAFT at 10.00.
      course(ids.draftCheap, "pub", { priceAmountMinor: 70000 }),
      course(ids.draftCheap, "draft", {
        priceAmountMinor: 1000,
        status: "draft",
      }),
      // Only a package.
      course(ids.packaged, "p", {
        priceAmountMinor: 15000,
        priceUnit: "per_course",
      }),
      // One course must satisfy unit AND type AND level AND length.
      course(ids.combo, "gen", {
        priceAmountMinor: 20000,
        courseType: "general_english",
        minEnglishLevel: "A1",
        minWeeks: 2,
        maxWeeks: 4,
      }),
      course(ids.combo, "ielts", {
        priceAmountMinor: 1000,
        priceUnit: "per_course",
        courseType: "ielts_preparation",
        minEnglishLevel: "C1",
        minWeeks: 20,
        maxWeeks: 40,
      }),
      // GBP weekly and SAR weekly and a SAR package.
      course(ids.twoCurrencies, "gbp", { priceAmountMinor: 30000 }),
      course(ids.twoCurrencies, "sar", {
        priceAmountMinor: 90000,
        priceCurrency: "SAR",
      }),
      course(ids.twoCurrencies, "sar-p", {
        priceAmountMinor: 50000,
        priceCurrency: "SAR",
        priceUnit: "per_course",
      }),
    ]);
});

afterAll(async () => {
  const schoolIds = Object.values(ids).filter(
    (id) => id !== ids.city && id !== ids.user,
  );
  await db().delete(shortlistItems).where(eq(shortlistItems.userId, ids.user));
  await db().delete(users).where(eq(users.id, ids.user));
  await db().delete(courses).where(inArray(courses.schoolId, schoolIds));
  await db().delete(schools).where(inArray(schools.id, schoolIds));
  await db().delete(cities).where(eq(cities.id, ids.city));
  await db().delete(countries).where(eq(countries.code, COUNTRY));
});

describe("price lines carry their unit", () => {
  it("is one line per currency AND unit, never one lowest across units", async () => {
    const mixed = bySlug(await find({}), "mixed")!;
    expect(mixed.prices).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 40000,
        basis: null,
        tierRange: null,
      },
      {
        currency: "GBP",
        unit: "per_course",
        lowestPriceMinor: 10000,
        basis: null,
        tierRange: null,
      },
    ]);
  });

  it("orders lines by currency, then per_week, per_course, per_night", async () => {
    const lines = bySlug(await find({}), "two-currencies")!.prices;
    expect(lines.map((l) => `${l.currency}/${l.unit}`)).toEqual([
      "GBP/per_week",
      "SAR/per_week",
      "SAR/per_course",
    ]);
  });

  it("ignores a draft course when taking the lowest", async () => {
    expect(bySlug(await find({}), "draft-cheap")!.prices).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 70000,
        basis: null,
        tierRange: null,
      },
    ]);
  });

  it("is the same on the school page, with the unit", async () => {
    const detail = await service.getBySlug(actor, "mixed");
    expect(detail.prices).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 40000,
        basis: null,
        tierRange: null,
      },
      {
        currency: "GBP",
        unit: "per_course",
        lowestPriceMinor: 10000,
        basis: null,
        tierRange: null,
      },
    ]);
  });

  it("is the same on the shortlist and comparison, with the unit", async () => {
    await shortlist.add(userActor(), { schoolId: ids.mixed });
    const [entry] = await shortlist.list(userActor());
    expect(entry!.prices).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 40000,
        basis: null,
        tierRange: null,
      },
      {
        currency: "GBP",
        unit: "per_course",
        lowestPriceMinor: 10000,
        basis: null,
        tierRange: null,
      },
    ]);
    const [compared] = await shortlist.compare(userActor());
    expect(compared!.prices).toEqual(entry!.prices);
  });
});

describe("price lines agree with the priceUnit filter", () => {
  it("are limited to that unit, so the card says what the filter matched", async () => {
    const mixed = bySlug(await find({ priceUnit: "per_week" }), "mixed")!;
    // Without this, "from 100.00 / week" would be a package price.
    expect(mixed.prices).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 40000,
        basis: null,
        tierRange: null,
      },
    ]);
    const packaged = bySlug(await find({ priceUnit: "per_course" }), "mixed")!;
    expect(packaged.prices).toEqual([
      {
        currency: "GBP",
        unit: "per_course",
        lowestPriceMinor: 10000,
        basis: null,
        tierRange: null,
      },
    ]);
  });

  it("show only that unit across every currency", async () => {
    const lines = bySlug(
      await find({ priceUnit: "per_week" }),
      "two-currencies",
    )!.prices;
    expect(lines.map((l) => `${l.currency}/${l.unit}`)).toEqual([
      "GBP/per_week",
      "SAR/per_week",
    ]);
  });

  it("show the lowest MATCHING price when bounds are on", async () => {
    const at = async (params: Record<string, string>) =>
      bySlug(
        await find({ currency: "GBP", priceUnit: "per_week", ...params }),
        "two-weekly",
      )!.prices;
    // 200.00 and 500.00 a week.
    expect(await at({})).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 20000,
        basis: null,
        tierRange: null,
      },
    ]);
    // A floor of 300.00 is met only by the 500.00 course: that is the price
    // the card must show, not the 200.00 that does not match.
    expect(await at({ minPrice: "30000" })).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 50000,
        basis: null,
        tierRange: null,
      },
    ]);
    expect(await at({ maxPrice: "30000" })).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 20000,
        basis: null,
        tierRange: null,
      },
    ]);
    expect(await at({ minPrice: "10000", maxPrice: "60000" })).toEqual([
      {
        currency: "GBP",
        unit: "per_week",
        lowestPriceMinor: 20000,
        basis: null,
        tierRange: null,
      },
    ]);
  });

  it("bounds limit the lines to the bounded currency", async () => {
    const lines = bySlug(
      await find({
        currency: "SAR",
        priceUnit: "per_week",
        maxPrice: "100000",
      }),
      "two-currencies",
    )!.prices;
    expect(lines).toEqual([
      {
        currency: "SAR",
        unit: "per_week",
        lowestPriceMinor: 90000,
        basis: null,
        tierRange: null,
      },
    ]);
  });

  it("are unchanged with no unit and no bounds (every unit, every currency)", async () => {
    const lines = bySlug(
      await find({ currency: "GBP" }),
      "two-currencies",
    )!.prices;
    expect(lines).toHaveLength(3);
  });

  it("never come back empty for a school the query returned", async () => {
    const cases: Record<string, string>[] = [
      { priceUnit: "per_week" },
      { priceUnit: "per_course" },
      { currency: "GBP", priceUnit: "per_week", minPrice: "30000" },
      { currency: "GBP", priceUnit: "per_week", maxPrice: "30000" },
    ];
    for (const params of cases) {
      for (const row of await find(params)) {
        expect(
          row.prices.length,
          `${row.slug} ${JSON.stringify(params)}`,
        ).toBeGreaterThan(0);
      }
    }
  });
});

describe("the price sort agrees with the displayed price", () => {
  it("orders by exactly the figure each result shows", async () => {
    for (const sort of ["price_asc", "price_desc"] as const) {
      const rows = await find({
        currency: "GBP",
        priceUnit: "per_week",
        sort,
      });
      const shown = rows.map((row) => row.prices[0]!.lowestPriceMinor);
      const expected = [...shown].sort((a, b) =>
        sort === "price_asc" ? a - b : b - a,
      );
      expect(shown, sort).toEqual(expected);
    }
  });

  it("sorts a school by its lowest weekly price, not its package", async () => {
    const rows = await find({
      currency: "GBP",
      priceUnit: "per_week",
      sort: "price_asc",
    });
    const order = rows.map((row) => row.slug);
    // two-weekly 200, two-currencies 300, mixed 400, draft-cheap 700 (not its
    // 10.00 draft), and combo 200 is the tie below.
    expect(order.indexOf("two-currencies")).toBeLessThan(
      order.indexOf("mixed"),
    );
    expect(order.indexOf("mixed")).toBeLessThan(order.indexOf("draft-cheap"));
  });

  it("orders by the lowest MATCHING price when bounds are on", async () => {
    const rows = await find({
      currency: "GBP",
      priceUnit: "per_week",
      minPrice: "30000",
      sort: "price_asc",
    });
    // two-weekly matches through its 500.00 course, so it sorts at 500, after
    // two-currencies (300) and mixed (400): not first at its non-matching 200.
    const order = rows.map((row) => row.slug);
    expect(order.indexOf("mixed")).toBeLessThan(order.indexOf("two-weekly"));
    const shown = rows.map((row) => row.prices[0]!.lowestPriceMinor);
    expect(shown).toEqual([...shown].sort((a, b) => a - b));
  });

  it("is stable across pages when prices tie", async () => {
    const params = {
      currency: "GBP",
      priceUnit: "per_week",
      sort: "price_desc",
      pageSize: "2",
    };
    const first = await service.search(actor, { country: COUNTRY, ...params });
    const seen: string[] = [];
    for (let page = 1; page <= first.pagination.totalPages; page += 1) {
      const result = await service.search(actor, {
        country: COUNTRY,
        ...params,
        page,
      });
      seen.push(...result.data.map((row) => row.slug));
    }
    expect(seen.length).toBe(first.pagination.totalItems);
    expect(new Set(seen).size).toBe(seen.length);
  });
});

describe("priceUnit combines with the other course criteria on one course", () => {
  it("needs the SAME course to be in the unit and the type", async () => {
    // combo's weekly course is general_english; its ielts course is a package.
    expect(
      await find({ priceUnit: "per_week", courseType: "ielts_preparation" }),
    ).toEqual([]);
    expect(
      (
        await find({ priceUnit: "per_course", courseType: "ielts_preparation" })
      ).map((row) => row.slug),
    ).toEqual(["combo"]);
  });

  it("needs the SAME course to be in the unit and open to the level", async () => {
    // The weekly course admits A1; the C1 package does not admit a B1 student.
    expect(
      (await find({ priceUnit: "per_week", level: "B1" })).map((r) => r.slug),
    ).toContain("combo");
    expect(
      (await find({ priceUnit: "per_course", level: "B1" })).map((r) => r.slug),
    ).not.toContain("combo");
  });

  it("needs the SAME course to be in the unit and the length", async () => {
    // 20 to 40 weeks is the package; the weekly course is 2 to 4.
    expect(
      (await find({ priceUnit: "per_week", minDuration: "20" })).map(
        (r) => r.slug,
      ),
    ).not.toContain("combo");
    expect(
      (await find({ priceUnit: "per_course", minDuration: "20" })).map(
        (r) => r.slug,
      ),
    ).toContain("combo");
    expect(
      (await find({ priceUnit: "per_week", maxDuration: "3" })).map(
        (r) => r.slug,
      ),
    ).toContain("combo");
  });
});

describe("a NUL byte in any free-text parameter is a validation failure", () => {
  it.each(["name", "city", "currency", "country"])(
    "rejects it in %s",
    async (key) => {
      const error = await service
        .search(actor, { [key]: key === "country" ? "g\0" : "a\0b" })
        .then(
          () => null,
          (e: unknown) => e,
        );
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("validation_failed");
      expect((error as AppError).publicMessage).toMatch(new RegExp(key));
    },
  );

  it("rejects it with a price sort and a price bound too", async () => {
    for (const params of [
      { currency: "\0\0\0", sort: "price_asc" },
      { currency: "\0\0\0", maxPrice: "1" },
    ]) {
      const error = await service.search(actor, params).then(
        () => null,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("validation_failed");
    }
  });

  it("still accepts ordinary text, including non-Latin text", async () => {
    await expect(
      service.search(actor, { name: "مدرسة", city: "london" }),
    ).resolves.toBeDefined();
  });
});
