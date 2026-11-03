import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { sql, type SQL } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";

/**
 * Migration 0024: every invariant the catalogue provenance columns promise is
 * enforced by the DATABASE, proved with raw SQL so a service that forgets to
 * check cannot get around it. Each case names the constraint that must refuse.
 */

const database = db();
const COUNTRY = "zz";
const SLUG_PREFIX = "itest-0024-";

let cityId: string;
let schoolId: string;
let courseId: string;

/** Asserts the statement was refused by a SPECIFIC named constraint. */
async function expectRejected(run: () => Promise<unknown>, constraint: string) {
  let thrown: unknown;
  try {
    await run();
  } catch (error) {
    thrown = error;
  }
  expect(thrown, `expected ${constraint} to reject`).toBeDefined();
  const names: string[] = [];
  for (
    let current: unknown = thrown;
    current instanceof Error;
    current = current.cause
  ) {
    const name = (current as { constraint_name?: string }).constraint_name;
    if (name) names.push(name);
  }
  expect(names).toContain(constraint);
}

async function cleanup() {
  await database.execute(
    sql`delete from schools where slug like ${SLUG_PREFIX + "%"}`,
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
  cityId = randomUUID();
  await database.execute(
    sql`insert into cities (id, country_code, name_en, slug) values (${cityId}, ${COUNTRY}, 'Testville', 'itest-0024-testville')`,
  );
  schoolId = randomUUID();
  await database.execute(
    sql`insert into schools (id, slug, name, city_id) values (${schoolId}, ${SLUG_PREFIX + "base"}, 'Base', ${cityId})`,
  );
  courseId = randomUUID();
  await database.execute(
    sql`insert into courses (id, school_id, slug, name, course_type, price_amount_minor, price_currency)
        values (${courseId}, ${schoolId}, 'c1', 'C1', 'general_english', 20000, 'EUR')`,
  );
});
afterAll(cleanup);

describe("0024 defaults on rows written the old way", () => {
  it("a school defaults to public information, not a partner", async () => {
    const rows = await database.execute(
      sql`select partner_status, source_url, checked_on, confidence from schools where id = ${schoolId}`,
    );
    expect(rows[0]).toMatchObject({
      partner_status: "public_information",
      source_url: null,
      checked_on: null,
      confidence: null,
    });
  });

  it("a course has no basis, no promo and no documents", async () => {
    const rows = await database.execute(
      sql`select price_basis, promo_price_minor, required_documents from courses where id = ${courseId}`,
    );
    expect(rows[0]).toMatchObject({
      price_basis: null,
      promo_price_minor: null,
      required_documents: [],
    });
  });
});

describe("schools provenance", () => {
  const upd = (set: SQL) => () =>
    database.execute(sql`update schools set ${set} where id = ${schoolId}`);

  it.each<[string, SQL]>([
    ["schools_partner_status_valid", sql`partner_status = 'official'`],
    ["schools_confidence_valid", sql`confidence = 'certain'`],
    [
      "schools_source_url_https",
      sql`source_url = 'http://x.example/a', checked_on = '2026-11-01'`,
    ],
    [
      "schools_source_url_https",
      sql`source_url = 'javascript:alert(1)', checked_on = '2026-11-01'`,
    ],
    [
      "schools_source_needs_checked_on",
      sql`source_url = 'https://x.example/a'`,
    ],
    ["schools_verified_needs_source", sql`confidence = 'verified'`],
    ["schools_map_url_https", sql`map_url = 'http://maps.example/x'`],
    ["schools_coordinates_valid", sql`latitude = 53.3`],
    ["schools_coordinates_valid", sql`latitude = 91, longitude = 0`],
    ["schools_coordinates_valid", sql`latitude = 0, longitude = 181`],
    ["schools_contact_email_shape", sql`contact_email = 'not an email'`],
    ["schools_arabic_not_blank", sql`summary_ar = '   '`],
  ])("%s refuses an update", async (constraint, set) => {
    await expectRejected(upd(set), constraint);
  });

  it("accepts a fully provenanced school", async () => {
    await upd(
      sql`partner_status = 'public_information', source_url = 'https://x.example/a', checked_on = '2026-11-01', confidence = 'verified', latitude = 53.349805, longitude = -6.26031, contact_email = 'info@x.example', map_url = 'https://maps.example/x'`,
    )();
  });
});

describe("courses price provenance", () => {
  const upd = (set: SQL) => () =>
    database.execute(sql`update courses set ${set} where id = ${courseId}`);

  it.each<[string, SQL]>([
    [
      "courses_price_basis_valid",
      sql`price_basis = 'cheap', price_source_url = 'https://x.example/p', price_checked_on = '2026-11-01'`,
    ],
    ["courses_price_confidence_valid", sql`price_confidence = 'sure'`],
    // A price that declares what it means must say where it came from and when.
    ["courses_price_basis_needs_provenance", sql`price_basis = 'exact'`],
    [
      "courses_price_basis_needs_provenance",
      sql`price_basis = 'exact', price_source_url = 'https://x.example/p'`,
    ],
    [
      "courses_price_basis_needs_provenance",
      sql`price_basis = 'from', price_checked_on = '2026-11-01'`,
    ],
    ["courses_price_source_https", sql`price_source_url = 'ftp://x.example/p'`],
    ["courses_hours_positive", sql`hours_per_week = 0`],
    ["courses_promo_complete", sql`promo_price_minor = 100`],
    ["courses_promo_complete", sql`promo_ends_on = '2026-12-31'`],
    [
      "courses_promo_below_price",
      sql`promo_price_minor = 20000, promo_ends_on = '2026-12-31'`,
    ],
    [
      "courses_promo_below_price",
      sql`promo_price_minor = -1, promo_ends_on = '2026-12-31'`,
    ],
    ["courses_price_non_negative", sql`price_amount_minor = -5`],
    // An unpublished fee is stored as 0: a nonzero fee cannot be "not published".
    [
      "courses_unpublished_fee_is_zero",
      sql`enrolment_fee_published = false, enrolment_fee_minor = 7500`,
    ],
  ])("%s refuses an update", async (constraint, set) => {
    await expectRejected(upd(set), constraint);
  });

  it("accepts a dated, sourced, promoted price", async () => {
    await upd(
      sql`price_basis = 'from', price_source_url = 'https://x.example/p', price_checked_on = '2026-11-01', price_confidence = 'verified', promo_price_minor = 18000, promo_ends_on = '2026-12-31', hours_per_week = 20`,
    )();
  });
});

describe("accommodation price provenance", () => {
  const insert = (col: string, val: string) => () =>
    database.execute(
      sql`insert into accommodations (school_id, name, accommodation_type, price_amount_minor, price_currency, ${sql.raw(col)})
          values (${schoolId}, ${"A-" + randomUUID()}, 'homestay', 10000, 'EUR', ${val})`,
    );

  it("refuses a declared basis without source and date", async () => {
    await expectRejected(
      insert("price_basis", "exact"),
      "accommodations_price_basis_needs_provenance",
    );
  });
  it("refuses a non-https source", async () => {
    await expectRejected(
      insert("price_source_url", "http://x.example"),
      "accommodations_price_source_https",
    );
  });
  it("refuses an unknown basis", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into accommodations (school_id, name, accommodation_type, price_amount_minor, price_currency, price_basis, price_source_url, price_checked_on)
              values (${schoolId}, ${"A-" + randomUUID()}, 'homestay', 10000, 'EUR', 'free', 'https://x.example/p', '2026-11-01')`,
        ),
      "accommodations_price_basis_valid",
    );
  });
});

describe("course_price_tiers", () => {
  const ins = (from: number, price: number) => () =>
    database.execute(
      sql`insert into course_price_tiers (course_id, from_weeks, price_minor) values (${courseId}, ${from}, ${price})`,
    );

  it("refuses from_weeks below 1", async () => {
    await expectRejected(ins(0, 100), "course_price_tiers_from_weeks_positive");
  });
  it("refuses a negative price", async () => {
    await expectRejected(ins(1, -1), "course_price_tiers_price_non_negative");
  });
  it("refuses two tiers starting in the same week, so tiers cannot overlap", async () => {
    await ins(5, 100)();
    await expectRejected(ins(5, 90), "course_price_tiers_course_from_unique");
  });
});

describe("course_intakes", () => {
  it("refuses an end before the start", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into course_intakes (course_id, starts_on, ends_on) values (${courseId}, '2026-09-10', '2026-09-01')`,
        ),
      "course_intakes_end_after_start",
    );
  });
  it("refuses the same start date twice", async () => {
    await database.execute(
      sql`insert into course_intakes (course_id, starts_on) values (${courseId}, '2027-01-11')`,
    );
    await expectRejected(
      () =>
        database.execute(
          sql`insert into course_intakes (course_id, starts_on) values (${courseId}, '2027-01-11')`,
        ),
      "course_intakes_course_starts_unique",
    );
  });
});

describe("school_accreditations: three kinds, never confused", () => {
  const ins =
    (
      body: string,
      kind: string,
      regNo: string | null = null,
      url: string | null = null,
      checked: string | null = null,
      confidence = "unverified",
    ) =>
    () =>
      database.execute(
        sql`insert into school_accreditations (school_id, body, kind, registration_number, register_url, checked_on, confidence)
            values (${schoolId}, ${body}, ${kind}, ${regNo}, ${url}, ${checked}, ${confidence})`,
      );

  it("refuses an unknown kind", async () => {
    await expectRejected(
      ins("X", "official"),
      "school_accreditations_kind_valid",
    );
  });
  it("refuses a school's own claim marked verified", async () => {
    await expectRejected(
      ins(
        "ACELS",
        "claim_unverified",
        null,
        "https://r.example/x",
        "2026-11-01",
        "verified",
      ),
      "school_accreditations_claim_not_verified",
    );
  });
  it("refuses a registration without its number", async () => {
    await expectRejected(
      ins("CRICOS", "registration"),
      "school_accreditations_registration_needs_number",
    );
  });
  it("refuses a verified quality mark with no register page and date", async () => {
    await expectRejected(
      ins("Eaquals", "quality", null, null, null, "verified"),
      "school_accreditations_verified_needs_source",
    );
  });
  it("refuses a non-https register page", async () => {
    await expectRejected(
      ins(
        "Eaquals",
        "quality",
        null,
        "http://r.example",
        "2026-11-01",
        "verified",
      ),
      "school_accreditations_register_url_https",
    );
  });
  it("accepts a registration with a number, and refuses the same body and kind twice", async () => {
    await ins(
      "CRICOS",
      "registration",
      "03100G",
      "https://cricos.example/x",
      "2026-11-01",
      "verified",
    )();
    await expectRejected(
      ins("CRICOS", "registration", "03100G"),
      "school_accreditations_unique",
    );
  });
});

describe("school_faqs and school_sources", () => {
  it("refuses a blank answer", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into school_faqs (school_id, question_en, answer_en) values (${schoolId}, 'Q?', '  ')`,
        ),
      "school_faqs_text_not_blank",
    );
  });
  it("refuses an Arabic question without its answer", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into school_faqs (school_id, question_en, answer_en, question_ar) values (${schoolId}, 'Q?', 'A.', 'س؟')`,
        ),
      "school_faqs_arabic_pair",
    );
  });
  it("refuses a source with no retrieval date", async () => {
    await expect(
      database.execute(
        sql`insert into school_sources (school_id, label, url) values (${schoolId}, 'Site', 'https://x.example')`,
      ),
    ).rejects.toThrow();
  });
  it("refuses a non-https source and an unknown kind", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into school_sources (school_id, label, url, retrieved_on) values (${schoolId}, 'Site', 'http://x.example', '2026-11-01')`,
        ),
      "school_sources_url_https",
    );
    await expectRejected(
      () =>
        database.execute(
          sql`insert into school_sources (school_id, label, url, kind, retrieved_on) values (${schoolId}, 'Site', 'https://x.example', 'rumour', '2026-11-01')`,
        ),
      "school_sources_kind_valid",
    );
  });
});

describe("school_images permission record", () => {
  it("refuses a permission reference without licence and date", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into school_images (school_id, url, alt, permission_reference) values (${schoolId}, 'https://img.example/a.jpg', 'A classroom', 'email 2026-10-30')`,
        ),
      "school_images_permission_complete",
    );
  });
  it("accepts a complete permission record", async () => {
    await database.execute(
      sql`insert into school_images (school_id, url, alt, permission_reference, licence, attribution, permission_on)
          values (${schoolId}, 'https://img.example/b.jpg', 'A classroom', 'email 2026-10-30', 'Used with written permission', 'Photo: the school', '2026-10-30')`,
    );
  });
});

describe("migrations 0024 and 0025 are additive", () => {
  it.each([
    "drizzle/0024_catalogue_provenance.sql",
    "drizzle/0025_enrolment_fee_published.sql",
  ])(
    "%s never deletes, drops, renames or tightens anything on a populated table",
    (file) => {
      const text = readFileSync(file, "utf8");
      const withoutFkActions = text.replace(/ON DELETE cascade/gi, "");
      expect(withoutFkActions).not.toMatch(
        /\b(drop|rename|truncate|delete\s+from|alter\s+column|set\s+not\s+null)\b/i,
      );
    },
  );
});
