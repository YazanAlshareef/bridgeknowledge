import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { GET as listSchoolsRoute } from "@/app/api/v1/schools/route";
import { systemActor, anonymousActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  parseCatalogueFile,
  type ParsedCatalogue,
} from "@/server/domain/catalogue-import";
import { CatalogueImportService } from "@/server/services/catalogue-import.service";
import { SchoolSearchService } from "@/server/services/school-search.service";
import { ShortlistService } from "@/server/services/shortlist.service";
import { SitemapService } from "@/server/services/sitemap.service";

/**
 * The catalogue importer against a real PostgreSQL. Uses a synthetic fixture
 * (`tests/fixtures/catalogue`), a throwaway country `zz`, and two synthetic
 * "demo" schools passed through the `demoSlugs` seam, so the real 20 demo
 * schools that other suites rely on are never touched here.
 */

const database = db();
const service = new CatalogueImportService();
const actor = systemActor("catalogue-import-test");
const COUNTRY = "zz";
const PREFIX = "itest-0024-";
const DEMO_SLUGS = [`${PREFIX}demo-one`, `${PREFIX}demo-two`];

const fixture = () =>
  JSON.parse(
    readFileSync("tests/fixtures/catalogue/schools.fixture.json", "utf8"),
  );
const parsed = (): ParsedCatalogue => parseCatalogueFile(fixture());
const FIXTURE_SLUGS = [`${PREFIX}fixture-alpha`, `${PREFIX}fixture-beta`];

async function one<T = Record<string, unknown>>(
  query: ReturnType<typeof sql>,
): Promise<T> {
  const rows = await database.execute(query);
  return rows[0] as T;
}

async function count(table: string, where = sql`true`): Promise<number> {
  const row = await one<{ n: number }>(
    sql`select count(*)::int as n from ${sql.raw(table)} where ${where}`,
  );
  return row.n;
}

async function cleanup() {
  await database.execute(
    sql`delete from applications where reference like ${PREFIX + "%"}`,
  );
  await database.execute(sql`delete from users where email like 'itest0024+%'`);
  await database.execute(
    sql`delete from schools where slug like ${PREFIX + "%"}`,
  );
  await database.execute(
    sql`delete from cities where country_code = ${COUNTRY}`,
  );
  await database.execute(sql`delete from countries where code = ${COUNTRY}`);
}

beforeAll(cleanup);
afterAll(cleanup);
beforeEach(async () => {
  await cleanup();
  await database.execute(
    sql`insert into countries (code, name_en, slug) values (${COUNTRY}, 'Testland', 'itest-0024-testland')`,
  );
});

const apply = (extra: Partial<Parameters<typeof service.run>[2]> = {}) =>
  service.run(actor, parsed(), {
    apply: true,
    publish: false,
    archiveDemo: false,
    ...extra,
  });

describe("dry run", () => {
  it("writes nothing, but reports exactly what it would write", async () => {
    const report = await service.run(actor, parsed(), {
      apply: false,
      publish: false,
      archiveDemo: false,
    });
    expect(report.mode).toBe("DRY-RUN");
    expect(report.counts.schools.created).toBe(2);
    expect(report.lines).toContain(
      `CREATE school ${PREFIX}fixture-alpha (draft)`,
    );
    expect(report.citiesCreated).toEqual([
      `zz/${PREFIX}corkish`,
      `zz/${PREFIX}melbish`,
    ]);
    expect(await count("schools", sql`slug like ${PREFIX + "%"}`)).toBe(0);
    expect(await count("cities", sql`country_code = ${COUNTRY}`)).toBe(0);
    expect(
      await count("course_price_tiers", sql`price_minor in (29500, 26000)`),
    ).toBe(0);
  });

  it("still runs the database constraints (a bad row fails the dry run too)", async () => {
    const bad = parsed();
    bad.rows[1]!.latitude = "95.000000";
    bad.rows[1]!.longitude = "0.000000";
    await expect(
      service.run(actor, bad, {
        apply: false,
        publish: false,
        archiveDemo: false,
      }),
    ).rejects.toThrow();
  });
});

describe("apply", () => {
  it("creates only ready rows, as draft public-information schools", async () => {
    const report = await apply();
    expect(report.mode).toBe("APPLIED");

    const schools = await database.execute(
      sql`select slug, status, partner_status, source_url, checked_on::text as checked_on, confidence, accreditations
          from schools where slug like ${PREFIX + "%"} order by slug`,
    );
    expect(schools.map((s) => s.slug)).toEqual(FIXTURE_SLUGS);
    for (const s of schools) {
      expect(s.status).toBe("draft");
      expect(s.partner_status).toBe("public_information");
    }
    // Skipped and denylisted rows are never written.
    expect(await count("schools", sql`slug = 'els-language-centers'`)).toBe(0);
    expect(
      await count("schools", sql`slug = ${PREFIX + "fixture-gamma"}`),
    ).toBe(0);
    expect(report.skipped.map((s) => s.slug).sort()).toEqual([
      "els-language-centers",
      `${PREFIX}fixture-gamma`,
    ]);
  });

  it("stores tiers, promo, provenance, intakes, accreditation kinds and sources", async () => {
    await apply();
    const course = await one<{
      id: string;
      price_basis: string;
      price_checked_on: string;
      promo_price_minor: number;
      promo_ends_on: string;
      price_source_url: string;
      hours_per_week: number;
      requires_placement_test: boolean;
      required_documents: string[];
      enrolment_fee_minor: number;
    }>(
      sql`select c.id, price_basis, price_checked_on::text, promo_price_minor, promo_ends_on::text, price_source_url,
                 hours_per_week, requires_placement_test, required_documents, enrolment_fee_minor
          from courses c join schools s on s.id = c.school_id
          where s.slug = ${PREFIX + "fixture-alpha"} and c.slug = 'general-english-20-hours-per-week'`,
    );
    expect(course).toMatchObject({
      price_basis: "from",
      price_checked_on: "2026-11-01",
      promo_price_minor: 26550,
      promo_ends_on: "2026-12-31",
      price_source_url: "https://alpha.example/fees/",
      hours_per_week: 20,
      requires_placement_test: true,
      required_documents: ["Passport"],
      enrolment_fee_minor: 7500,
    });
    const tiers = await database.execute(
      sql`select from_weeks, price_minor from course_price_tiers where course_id = ${course.id} order by from_weeks`,
    );
    expect(tiers.map((t) => [t.from_weeks, t.price_minor])).toEqual([
      [1, 29500],
      [5, 26000],
      [12, 23000],
    ]);
    expect(await count("course_intakes", sql`course_id = ${course.id}`)).toBe(
      1,
    );

    const acc = await database.execute(
      sql`select a.body, a.kind, a.registration_number, a.confidence
          from school_accreditations a join schools s on s.id = a.school_id
          where s.slug like ${PREFIX + "%"} order by a.body`,
    );
    expect(acc.map((a) => [a.body, a.kind, a.confidence])).toEqual([
      ["ACELS", "claim_unverified", "unverified"],
      ["CRICOS", "registration", "verified"],
      ["Eaquals", "quality", "verified"],
    ]);

    // The legacy text[] holds ONLY verified quality marks: the school's own
    // claim and the government registration never appear as "accredited by".
    const legacy = await database.execute(
      sql`select slug, accreditations from schools where slug like ${PREFIX + "%"} order by slug`,
    );
    expect(legacy.map((s) => s.accreditations)).toEqual([["Eaquals"], []]);

    expect(
      await count(
        "school_sources",
        sql`school_id in (select id from schools where slug = ${PREFIX + "fixture-alpha"})`,
      ),
    ).toBe(2);
  });

  it("skips accommodation with no price and keeps an inferred currency labelled", async () => {
    const report = await apply();
    expect(
      await count(
        "accommodations",
        sql`school_id in (select id from schools where slug like ${PREFIX + "%"})`,
      ),
    ).toBe(1);
    expect(report.warnings.join("\n")).toMatch(/no price published/);
    const beta = await one<{
      price_basis: string;
      enrolment_fee_minor: number;
      enrolment_fee_published: boolean;
    }>(
      sql`select price_basis, enrolment_fee_minor, enrolment_fee_published from courses where school_id = (select id from schools where slug = ${PREFIX + "fixture-beta"})`,
    );
    expect(beta.price_basis).toBe("estimate");
    // A missing fee is not a free one: 0 stored, flagged not published.
    expect(beta.enrolment_fee_minor).toBe(0);
    expect(beta.enrolment_fee_published).toBe(false);
  });

  it("publishes only when asked", async () => {
    await apply({ publish: true });
    const row = await one<{ n: number }>(
      sql`select count(*)::int as n from schools where slug like ${PREFIX + "%"} and status = 'published'`,
    );
    expect(row.n).toBe(2);
  });

  it("refuses a file with problems and a caller that is not the system", async () => {
    const bad = parseCatalogueFile({
      ...fixture(),
      schools: [{ ...fixture().schools[0], websiteUrl: "http://nope" }],
    });
    await expect(
      service.run(actor, bad, {
        apply: true,
        publish: false,
        archiveDemo: false,
      }),
    ).rejects.toMatchObject({ code: "validation_failed" });
    await expect(
      service.run(anonymousActor, parsed(), {
        apply: true,
        publish: false,
        archiveDemo: false,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(await count("schools", sql`slug like ${PREFIX + "%"}`)).toBe(0);
  });
});

describe("idempotence", () => {
  it("a second apply reports everything unchanged and touches nothing", async () => {
    await apply();
    const before = await database.execute(
      sql`select slug, updated_at::text from schools where slug like ${PREFIX + "%"} order by slug`,
    );
    const second = await apply();
    for (const [name, c] of Object.entries(second.counts)) {
      expect(
        { name, created: c.created, updated: c.updated, removed: c.removed },
        name,
      ).toEqual({ name, created: 0, updated: 0, removed: 0 });
    }
    expect(second.counts.schools.unchanged).toBe(2);
    expect(second.lines).toEqual([]);
    const after = await database.execute(
      sql`select slug, updated_at::text from schools where slug like ${PREFIX + "%"} order by slug`,
    );
    expect(after).toEqual(before);
  });

  it("never changes an existing school's partner status", async () => {
    await apply();
    await database.execute(
      sql`update schools set partner_status = 'partner' where slug = ${PREFIX + "fixture-alpha"}`,
    );
    await apply();
    const row = await one<{ partner_status: string }>(
      sql`select partner_status from schools where slug = ${PREFIX + "fixture-alpha"}`,
    );
    expect(row.partner_status).toBe("partner");
  });

  it("updates changed fields and archives a course that left the file", async () => {
    await apply();
    const changed = parsed();
    changed.rows[0]!.courses = changed.rows[0]!.courses.slice(0, 1);
    changed.rows[0]!.courses[0]!.priceAmountMinor = 31000;
    const report = await service.run(actor, changed, {
      apply: true,
      publish: false,
      archiveDemo: false,
    });
    expect(report.counts.courses.updated).toBe(1);
    expect(report.counts.courses.archived).toBe(1);
    const rows = await database.execute(
      sql`select slug, status, price_amount_minor from courses
          where school_id = (select id from schools where slug = ${PREFIX + "fixture-alpha"}) order by slug`,
    );
    expect(rows.map((r) => [r.slug, r.status])).toEqual([
      ["general-english-20-hours-per-week", "draft"],
      ["ielts-preparation", "archived"],
    ]);
    // Archived, not deleted.
    expect(rows).toHaveLength(2);
  });
});

describe("schools that leave the file", () => {
  it("are left untouched, and named in the report", async () => {
    await apply({ publish: true });
    const onlyAlpha = parsed();
    onlyAlpha.rows = onlyAlpha.rows.filter(
      (r) => r.slug === `${PREFIX}fixture-alpha`,
    );
    const report = await service.run(actor, onlyAlpha, {
      apply: true,
      publish: false,
      archiveDemo: false,
    });
    expect(report.untouchedSchools).toEqual([`${PREFIX}fixture-beta`]);
    const beta = await one<{ status: string }>(
      sql`select status from schools where slug = ${PREFIX + "fixture-beta"}`,
    );
    expect(beta.status).toBe("published");
  });

  it("an empty file is refused before anything is read or written", async () => {
    const empty = parsed();
    empty.rows = [];
    await expect(
      service.run(actor, empty, {
        apply: true,
        publish: false,
        archiveDemo: true,
      }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });
});

describe("one transaction", () => {
  it("rolls back the first school when the second fails a database constraint", async () => {
    const bad = parsed();
    // Passes the zod rules, refused by schools_coordinates_valid.
    bad.rows[1]!.latitude = "95.000000";
    bad.rows[1]!.longitude = "0.000000";
    await expect(
      service.run(actor, bad, {
        apply: true,
        publish: false,
        archiveDemo: false,
      }),
    ).rejects.toThrow();
    expect(await count("schools", sql`slug like ${PREFIX + "%"}`)).toBe(0);
    expect(await count("cities", sql`country_code = ${COUNTRY}`)).toBe(0);
  });
});

describe("archiving the demo schools", () => {
  async function seedDemo() {
    const [city] = await database.execute(
      sql`insert into cities (country_code, name_en, slug) values (${COUNTRY}, 'Demoville', ${PREFIX + "demoville"}) returning id`,
    );
    const userId = randomUUID();
    await database.execute(
      sql`insert into users (id, email, role) values (${userId}, ${"itest0024+" + userId + "@example.test"}, 'student'::user_role)`,
    );
    const ids: { school: string; course: string }[] = [];
    for (const [i, slug] of DEMO_SLUGS.entries()) {
      const [school] = await database.execute(
        sql`insert into schools (slug, name, city_id, status) values (${slug}, ${"Itest Demo " + (i + 1)}, ${city!.id}, 'published') returning id`,
      );
      const [course] = await database.execute(
        sql`insert into courses (school_id, slug, name, course_type, price_amount_minor, price_currency, status)
            values (${school!.id}, 'general', 'General', 'general_english', 20000, 'EUR', 'published') returning id`,
      );
      await database.execute(
        sql`insert into accommodations (school_id, name, accommodation_type, price_amount_minor, price_currency, status)
            values (${school!.id}, 'Homestay', 'homestay', 10000, 'EUR', 'published')`,
      );
      ids.push({ school: school!.id as string, course: course!.id as string });
    }
    // Rows that CASCADE (shortlist) and that RESTRICT (application) on the school.
    await database.execute(
      sql`insert into shortlist_items (user_id, school_id) values (${userId}, ${ids[0]!.school})`,
    );
    await database.execute(
      sql`insert into applications (reference, student_user_id, created_by_user_id, school_id, course_id)
          values (${PREFIX + "app-1"}, ${userId}, ${userId}, ${ids[0]!.school}, ${ids[0]!.course})`,
    );
    return { userId, ids };
  }

  it("archives demo schools, courses and accommodation and deletes nothing", async () => {
    const { userId } = await seedDemo();
    const report = await apply({ archiveDemo: true, demoSlugs: DEMO_SLUGS });

    expect(report.demoArchived).toEqual({
      schools: 2,
      courses: 2,
      accommodations: 2,
    });
    const states = await database.execute(
      sql`select status from schools where slug in (${sql.join(
        DEMO_SLUGS.map((d) => sql`${d}`),
        sql`, `,
      )}) `,
    );
    expect(states.map((s) => s.status)).toEqual(["archived", "archived"]);
    expect(
      await count(
        "courses",
        sql`status <> 'archived' and school_id in (select id from schools where slug in (${sql.join(
          DEMO_SLUGS.map((d) => sql`${d}`),
          sql`, `,
        )}))`,
      ),
    ).toBe(0);

    // Nothing deleted: the application (RESTRICT) and shortlist (CASCADE) survive.
    expect(
      await count("applications", sql`reference = ${PREFIX + "app-1"}`),
    ).toBe(1);
    expect(await count("shortlist_items", sql`user_id = ${userId}`)).toBe(1);
    expect(
      await count(
        "schools",
        sql`slug in (${sql.join(
          DEMO_SLUGS.map((d) => sql`${d}`),
          sql`, `,
        )})`,
      ),
    ).toBe(2);
  });

  it("a second run archives nothing new", async () => {
    await seedDemo();
    await apply({ archiveDemo: true, demoSlugs: DEMO_SLUGS });
    const again = await apply({ archiveDemo: true, demoSlugs: DEMO_SLUGS });
    expect(again.demoArchived.schools).toBe(0);
  });

  it("a dry run reports the archive and changes nothing", async () => {
    await seedDemo();
    const report = await service.run(actor, parsed(), {
      apply: false,
      publish: false,
      archiveDemo: true,
      demoSlugs: DEMO_SLUGS,
    });
    expect(report.lines).toContain(`ARCHIVE demo school ${DEMO_SLUGS[0]}`);
    expect(
      await count(
        "schools",
        sql`slug in (${sql.join(
          DEMO_SLUGS.map((d) => sql`${d}`),
          sql`, `,
        )}) and status = 'published'`,
      ),
    ).toBe(2);
  });

  it("archived schools never appear in search, sitemap, compare or the schools API", async () => {
    const { userId } = await seedDemo();
    const search = new SchoolSearchService();
    // Before: visible everywhere.
    const before = await search.search(anonymousActor, { name: "Itest Demo" });
    expect(before.data.map((s) => s.slug).sort()).toEqual(DEMO_SLUGS);
    expect(
      (await new SitemapService().catalogueEntries()).some((e) =>
        e.path.includes("demo-one"),
      ),
    ).toBe(true);

    await apply({ archiveDemo: true, demoSlugs: DEMO_SLUGS, publish: true });

    const after = await search.search(anonymousActor, { name: "Itest Demo" });
    expect(after.data).toEqual([]);
    await expect(
      search.getBySlug(anonymousActor, DEMO_SLUGS[0]!),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      search.getCourse(anonymousActor, DEMO_SLUGS[0]!, "general"),
    ).rejects.toMatchObject({ code: "not_found" });

    const entries = await new SitemapService().catalogueEntries();
    expect(entries.some((e) => e.path.includes("itest-0024-demo"))).toBe(false);
    // The imported, published fixture schools ARE listed.
    expect(entries.some((e) => e.path.includes("fixture-alpha"))).toBe(true);

    const compare = await new ShortlistService().compare({
      kind: "user",
      userId,
      role: "student",
      schoolIds: [],
      guardedStudentIds: [],
    });
    expect(compare).toEqual([]);

    const res = await listSchoolsRoute(
      new Request("http://localhost/api/v1/schools?name=Itest%20Demo"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: { data: { slug: string }[] };
    };
    expect(body.data.data).toEqual([]);
  });
});
