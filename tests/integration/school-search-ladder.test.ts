import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { anonymousActor, systemActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { ShortlistService } from "@/server/services/shortlist.service";
import { parseCatalogueFile } from "@/server/domain/catalogue-import";
import { CatalogueImportService } from "@/server/services/catalogue-import.service";
import { SchoolSearchService } from "@/server/services/school-search.service";

/**
 * A course's price LADDER decides what a school "costs from" (real-data QA,
 * items 1 and 2): the header, the card, the price filter and the price sort all
 * use the ladder's minimum, and a price filter matches when the course's
 * [ladder minimum, ladder maximum] range OVERLAPS the requested range. Built
 * from the importer's synthetic fixture: `alpha` has a ladder of EUR 230 to 295
 * (list price 295) and a second course at 300; `delta` is one flat course at
 * EUR 240, so by LIST price delta is cheaper than alpha, by LADDER alpha is.
 */

const database = db();
const actor = systemActor("ladder-test");
const search = new SchoolSearchService();
const COUNTRY = "zz";
const PREFIX = "itest-0024-";
const ALPHA = `${PREFIX}fixture-alpha`;
const DELTA = `${PREFIX}fixture-delta`;

function catalogue() {
  const file = JSON.parse(
    readFileSync("tests/fixtures/catalogue/schools.fixture.json", "utf8"),
  );
  const alpha = file.schools.find((s: { slug: string }) => s.slug === ALPHA);
  const delta = structuredClone(alpha);
  delta.slug = DELTA;
  delta.name = "Fixture Delta English College";
  delta.websiteUrl = "https://delta.example/";
  delta.sourceUrls = ["https://delta.example/"];
  delta.accreditations = [];
  delta.faqs = [];
  delta.courses = [
    {
      title: "General English Flat",
      courseType: "general_english",
      cefrLevel: "A2",
      hoursPerWeek: 20,
      minWeeks: 1,
      ageMin: 16,
      priceAmountMinor: 24000,
      currency: "EUR",
      priceUnit: "per_week",
      priceIsFrom: false,
      priceTiers: [],
      sourceUrl: "https://delta.example/",
      checkedOn: "2026-11-01",
    },
  ];
  // Two same-priced courses whose NAMES sort the wrong way as text (item 7).
  const programme = (title: string, minWeeks: number) => ({
    ...delta.courses[0],
    title,
    courseType: "general_english",
    minWeeks,
  });
  delta.courses.push(
    programme("Programme 12 weeks", 12),
    programme("Programme 6 weeks", 6),
    programme("Programme 10 weeks", 10),
  );
  file.schools = [alpha, delta];
  return parseCatalogueFile(file);
}

async function cleanup() {
  await database.execute(
    sql`delete from schools where slug like ${PREFIX + "%"}`,
  );
  await database.execute(
    sql`delete from cities where country_code = ${COUNTRY}`,
  );
  await database.execute(sql`delete from countries where code = ${COUNTRY}`);
}

beforeEach(async () => {
  await cleanup();
  await database.execute(
    sql`insert into countries (code, name_en, slug) values (${COUNTRY}, 'Testland', 'itest-0067-ladder')`,
  );
  await new CatalogueImportService().run(actor, catalogue(), {
    apply: true,
    publish: true,
    archiveDemo: false,
  });
});
afterAll(cleanup);

const find = async (
  params: NonNullable<Parameters<SchoolSearchService["search"]>[1]>,
) =>
  (
    await search.search(anonymousActor, {
      country: COUNTRY,
      ...params,
    })
  ).data.map((s) => s.slug);

const EUR_WEEK = { currency: "EUR", priceUnit: "per_week" } as const;

describe("the lowest price is the ladder minimum (item 1)", () => {
  it("the search card's price is the ladder minimum, with the ladder range", async () => {
    const { data } = await search.search(anonymousActor, { country: COUNTRY });
    const alpha = data.find((s) => s.slug === ALPHA)!;
    const entry = alpha.prices.find((p) => p.currency === "EUR")!;
    expect(entry.lowestPriceMinor).toBe(23000);
    expect(entry.tierRange).toEqual({ minMinor: 23000, maxMinor: 29500 });
    const delta = data.find((s) => s.slug === DELTA)!;
    expect(delta.prices[0]!.lowestPriceMinor).toBe(24000);
  });

  it("the school page header price is the same ladder minimum", async () => {
    const school = await search.getBySlug(anonymousActor, ALPHA);
    const entry = school.prices.find((p) => p.currency === "EUR")!;
    expect(entry.lowestPriceMinor).toBe(23000);
    expect(entry.tierRange).toEqual({ minMinor: 23000, maxMinor: 29500 });
  });
});

describe("a price filter matches when the ladder range overlaps (item 2)", () => {
  it("a maximum below the list price but at or above the ladder minimum matches", async () => {
    expect(await find({ ...EUR_WEEK, maxPrice: 23500 })).toEqual([ALPHA]);
    expect(await find({ ...EUR_WEEK, maxPrice: 23000 })).toEqual([ALPHA]);
    expect(await find({ ...EUR_WEEK, maxPrice: 22999 })).toEqual([]);
  });

  it("a window inside the ladder matches though it contains neither end", async () => {
    expect(
      (await find({ ...EUR_WEEK, minPrice: 26000, maxPrice: 27000 })).sort(),
    ).toEqual([ALPHA]);
  });

  it("a window that touches the ends matches; one beyond every course does not", async () => {
    expect(
      await find({ ...EUR_WEEK, minPrice: 29500, maxPrice: 29600 }),
    ).toEqual([ALPHA]);
    // alpha's other course lists at 300.00
    expect(
      await find({ ...EUR_WEEK, minPrice: 30000, maxPrice: 30500 }),
    ).toEqual([ALPHA]);
    expect(
      await find({ ...EUR_WEEK, minPrice: 30100, maxPrice: 40000 }),
    ).toEqual([]);
  });

  it("a flat-priced course still matches exactly its own price", async () => {
    expect(
      await find({ ...EUR_WEEK, minPrice: 24000, maxPrice: 24000 }),
    ).toEqual(expect.arrayContaining([DELTA]));
    expect(
      await find({ ...EUR_WEEK, minPrice: 24001, maxPrice: 24500 }),
    ).not.toContain(DELTA);
  });

  it("the price line a filtered result shows is the course's own lowest rate", async () => {
    const { data } = await search.search(anonymousActor, {
      country: COUNTRY,
      ...EUR_WEEK,
      minPrice: 26000,
      maxPrice: 27000,
    });
    const alpha = data.find((s) => s.slug === ALPHA)!;
    expect(alpha.prices[0]!.lowestPriceMinor).toBe(23000);
  });
});

describe("the price sort uses the ladder minimum (item 2)", () => {
  it("lowest first puts the school with the cheapest ladder first, not the cheapest list price", async () => {
    expect(await find({ ...EUR_WEEK, sort: "price_asc" })).toEqual([
      ALPHA,
      DELTA,
    ]);
    // Descending is by the same figure: delta's 240 above alpha's 230.
    expect(await find({ ...EUR_WEEK, sort: "price_desc" })).toEqual([
      DELTA,
      ALPHA,
    ]);
  });
});

describe("course lists are in natural order (item 7)", () => {
  it("shortest course first, and 6 weeks before 10 and 12", async () => {
    const school = await search.getBySlug(anonymousActor, DELTA);
    expect(school.courses.map((c) => c.name)).toEqual([
      "General English Flat",
      "Programme 6 weeks",
      "Programme 10 weeks",
      "Programme 12 weeks",
    ]);
  });
});

describe("saved schools show the same ladder minimum as search and compare (item C)", () => {
  it("the shortlist price is 230.00, not the 295.00 list price", async () => {
    const userId = randomUUID();
    await database.insert(users).values({
      id: userId,
      email: `ladder-${userId}@example.test`,
      role: "student",
      status: "active",
    });
    try {
      const actor = {
        kind: "user",
        userId,
        role: "student",
        schoolIds: [],
        guardedStudentIds: [],
      } as const;
      const alpha = (
        await search.search(anonymousActor, { country: COUNTRY })
      ).data.find((s) => s.slug === ALPHA)!;
      const shortlist = new ShortlistService();
      await shortlist.add(actor, { schoolId: alpha.id });
      const [entry] = await shortlist.list(actor);
      expect(
        entry!.prices.find((p) => p.currency === "EUR")!.lowestPriceMinor,
      ).toBe(23000);
      const [compared] = await shortlist.compare(actor);
      expect(
        compared!.prices.find((p) => p.currency === "EUR")!.lowestPriceMinor,
      ).toBe(23000);
    } finally {
      await database.execute(sql`delete from users where id = ${userId}`);
    }
  });
});
