import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { GET as listSchools } from "@/app/api/v1/schools/route";
import { GET as schoolBySlug } from "@/app/api/v1/schools/[slug]/route";
import { GET as courseBySlug } from "@/app/api/v1/schools/[slug]/courses/[courseSlug]/route";
import { anonymousActor, systemActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { parseCatalogueFile } from "@/server/domain/catalogue-import";
import { CatalogueImportService } from "@/server/services/catalogue-import.service";
import { SchoolSearchService } from "@/server/services/school-search.service";
import type {
  CourseDetailResult,
  SchoolDetailResult,
  SchoolSearchResult,
} from "@/server/services/school-search.types";

/**
 * What an Android client (or any API consumer) sees once the catalogue holds
 * real schools: the new provenance fields travel through the existing service
 * and `/api/v1/schools` routes, and nothing that was there before moved.
 */

const database = db();
const COUNTRY = "zz";
const PREFIX = "itest-0024-";
const ALPHA = `${PREFIX}fixture-alpha`;
const BETA = `${PREFIX}fixture-beta`;
const COURSE = "general-english-20-hours-per-week";
const search = new SchoolSearchService();

async function cleanup() {
  await database.execute(
    sql`delete from schools where slug like ${PREFIX + "%"}`,
  );
  await database.execute(
    sql`delete from cities where country_code = ${COUNTRY}`,
  );
  await database.execute(sql`delete from countries where code = ${COUNTRY}`);
}

beforeAll(async () => {
  await cleanup();
  await database.execute(
    sql`insert into countries (code, name_en, slug) values (${COUNTRY}, 'Testland', 'itest-0024-testland')`,
  );
  const parsed = parseCatalogueFile(
    JSON.parse(
      readFileSync("tests/fixtures/catalogue/schools.fixture.json", "utf8"),
    ),
  );
  await new CatalogueImportService().run(systemActor("api-test"), parsed, {
    apply: true,
    publish: true,
    archiveDemo: false,
  });
});
afterAll(cleanup);

const json = async <T>(res: Response) =>
  ((await res.json()) as { data: T }).data;
const ctx = (slug: string, courseSlug?: string) =>
  ({ params: Promise.resolve({ slug, courseSlug }) }) as never;

describe("GET /api/v1/schools/[slug]", () => {
  it("carries provenance, address, contact, FAQ, sources and Arabic text", async () => {
    const school = await json<SchoolDetailResult>(
      await schoolBySlug(
        new Request(`http://localhost/api/v1/schools/${ALPHA}`),
        ctx(ALPHA),
      ),
    );
    expect(school).toMatchObject({
      slug: ALPHA,
      partnerStatus: "public_information",
      sourceUrl: "https://alpha.example/",
      checkedOn: "2026-11-01",
      confidence: "verified",
      summaryAr: "مدرسة تجريبية لاختبارات الاستيراد.",
      address: {
        text: "1 Test Street, Corkish",
        mapUrl: "https://maps.example/alpha",
        latitude: 51.8985,
        longitude: -8.4756,
      },
      contact: { email: "info@alpha.example", phone: null, note: "Mon-Fri" },
    });
    expect(school.faqs).toEqual([
      {
        question: { en: "Do classes start every Monday?", ar: null },
        answer: { en: "Yes, on the school's price list.", ar: null },
      },
    ]);
    expect(school.sources.map((s) => s.url).sort()).toEqual([
      "https://alpha.example/",
      "https://alpha.example/fees/",
    ]);
  });

  it("keeps the three accreditation kinds apart; the legacy list holds only verified quality marks", async () => {
    const alpha = await search.getBySlug(anonymousActor, ALPHA);
    expect(alpha.accreditations).toEqual(["Eaquals"]);
    expect(
      alpha.accreditationRecords.map((a) => [a.body, a.kind, a.confidence]),
    ).toEqual([
      ["ACELS", "claim_unverified", "unverified"],
      ["Eaquals", "quality", "verified"],
    ]);
    const beta = await search.getBySlug(anonymousActor, BETA);
    expect(beta.accreditations).toEqual([]);
    expect(beta.accreditationRecords[0]).toMatchObject({
      body: "CRICOS",
      kind: "registration",
      registrationNumber: "03100G",
    });
  });

  it("returns tiers, a running promotion, intakes, requirements and a dated price", async () => {
    const alpha = await search.getBySlug(anonymousActor, ALPHA);
    const course = alpha.courses.find((c) => c.slug === COURSE)!;
    expect(course).toMatchObject({
      priceBasis: "from",
      priceCheckedOn: "2026-11-01",
      priceSourceUrl: "https://alpha.example/fees/",
      priceConfidence: "verified",
      hoursPerWeek: 20,
      intakeNote: "Every Monday",
      promo: { priceMinor: 26550, endsOn: "2026-12-31", note: "10% off" },
      requirements: {
        requiresPlacementTest: true,
        documents: ["Passport"],
      },
    });
    expect(course.priceTiers).toEqual([
      { fromWeeks: 1, priceMinor: 29500 },
      { fromWeeks: 5, priceMinor: 26000 },
      { fromWeeks: 12, priceMinor: 23000 },
    ]);
    expect(course.intakes).toEqual([
      { startsOn: "2027-01-11", endsOn: null, placesNote: null },
    ]);
  });

  it("stops returning a promotion once its end date has passed", async () => {
    await database.execute(
      sql`update courses set promo_ends_on = '2020-01-01' where slug = ${COURSE} and school_id = (select id from schools where slug = ${ALPHA})`,
    );
    const alpha = await search.getBySlug(anonymousActor, ALPHA);
    expect(alpha.courses.find((c) => c.slug === COURSE)!.promo).toBeNull();
  });

  it("flags a 'from' price so it is never shown as exact", async () => {
    const alpha = await search.getBySlug(anonymousActor, ALPHA);
    expect(alpha.prices).toEqual([
      {
        currency: "EUR",
        unit: "per_week",
        // The cheapest rate (the ladder's minimum), not the 1-week list price.
        lowestPriceMinor: 23000,
        basis: "from",
        tierRange: { minMinor: 23000, maxMinor: 29500 },
      },
    ]);
  });
});

describe("price basis follows the lowest-priced course", () => {
  it("search results label the lowest price with the basis of THAT course", async () => {
    const result = await search.search(anonymousActor, { name: "Fixture" });
    const byslug = new Map(result.data.map((s) => [s.slug, s]));
    // Alpha's EUR/week courses are a 'from' ladder of 23 000 to 29 500 and a
    // flat 30 000 (exact): the cheapest rate wins, and so does its basis.
    expect(byslug.get(ALPHA)!.prices[0]).toMatchObject({
      lowestPriceMinor: 23000,
      basis: "from",
    });
    expect(byslug.get(BETA)!.prices[0]).toMatchObject({
      currency: "AUD",
      lowestPriceMinor: 41000,
      basis: "estimate",
    });
    expect(byslug.get(ALPHA)).toMatchObject({
      partnerStatus: "public_information",
      checkedOn: "2026-11-01",
    });
  });
});

describe("existing contracts are intact", () => {
  it("the list and detail responses still carry every pre-0024 field", async () => {
    const list = await json<{ data: SchoolSearchResult[] }>(
      await listSchools(
        new Request("http://localhost/api/v1/schools?name=Fixture"),
      ),
    );
    const school = list.data.find((s) => s.slug === ALPHA)!;
    for (const key of [
      "id",
      "slug",
      "name",
      "city",
      "country",
      "summary",
      "accreditations",
      "yearFounded",
      "prices",
      "activeCourseCount",
      "coverImageUrl",
      "coverImageAlt",
      "courseTypes",
      "lessonsPerWeek",
      "minEntryLevel",
      "ageRange",
      "weeks",
    ]) {
      expect(school, key).toHaveProperty(key);
    }
    const detail = await json<CourseDetailResult>(
      await courseBySlug(
        new Request(
          `http://localhost/api/v1/schools/${ALPHA}/courses/${COURSE}`,
        ),
        ctx(ALPHA, COURSE),
      ),
    );
    expect(detail.school).toMatchObject({
      slug: ALPHA,
      partnerStatus: "public_information",
      checkedOn: "2026-11-01",
    });
    expect(detail.course.priceAmountMinor).toBe(29500);
    expect(detail.course.priceCurrency).toBe("EUR");
  });

  it("a school that predates provenance reads as nulls, not errors", async () => {
    await database.execute(
      sql`update schools set source_url = null, checked_on = null, confidence = null, address_text = null, map_url = null, latitude = null, longitude = null where slug = ${BETA}`,
    );
    await database.execute(
      sql`update courses set price_basis = null, price_source_url = null, price_checked_on = null, price_confidence = null where school_id = (select id from schools where slug = ${BETA})`,
    );
    const beta = await search.getBySlug(anonymousActor, BETA);
    expect(beta.checkedOn).toBeNull();
    expect(beta.address).toEqual({
      text: null,
      mapUrl: null,
      latitude: null,
      longitude: null,
    });
    expect(beta.courses[0]).toMatchObject({
      priceBasis: null,
      priceCheckedOn: null,
      promo: null,
      priceTiers: [],
    });
    expect(beta.prices[0]!.basis).toBeNull();
  });
});

describe("tierRange on a school's price line", () => {
  it("carries the cheapest and dearest weekly rate of the lowest course's ladder", async () => {
    const result = await search.search(anonymousActor, { name: "Fixture" });
    const byslug = new Map(result.data.map((s) => [s.slug, s]));
    expect(byslug.get(ALPHA)!.prices[0]).toMatchObject({
      lowestPriceMinor: 23000,
      tierRange: { minMinor: 23000, maxMinor: 29500 },
    });
    expect(byslug.get(BETA)!.prices[0]!.tierRange).toBeNull();
    const detail = await search.getBySlug(anonymousActor, ALPHA);
    expect(detail.prices[0]!.tierRange).toEqual({
      minMinor: 23000,
      maxMinor: 29500,
    });
  });
});

describe("enrolment fee: absent is not free", () => {
  it("the API says published for a stated fee and not published for a missing one", async () => {
    const alpha = await search.getBySlug(anonymousActor, ALPHA);
    expect(alpha.courses.every((c) => c.enrolmentFeePublished)).toBe(true);
    expect(alpha.courses[0]!.enrolmentFeeMinor).toBe(7500);
    const beta = await search.getBySlug(anonymousActor, BETA);
    expect(beta.courses[0]).toMatchObject({
      enrolmentFeeMinor: 0,
      enrolmentFeePublished: false,
    });
  });
});
