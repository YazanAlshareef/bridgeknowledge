import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";

/**
 * Proves the database enforces the rules the application relies on.
 *
 * These are deliberately written as raw inserts: the point is that the
 * DATABASE refuses bad data even if a future service forgets to check, which
 * is the whole argument for putting constraints in the schema.
 */

const database = db();

/** Inserts a minimal user and returns its id. */
async function insertUser(email: string, role = "student") {
  const id = randomUUID();
  await database.execute(
    sql`insert into users (id, email, role) values (${id}, ${email}, ${role}::user_role)`,
  );
  return id;
}

/**
 * Asserts the statement was refused by a SPECIFIC named constraint.
 *
 * Drizzle wraps driver errors, so the constraint name is on the cause chain
 * rather than the top-level message. Matching the name (not just "it threw")
 * is what stops a test passing for the wrong reason — a typo in the SQL would
 * otherwise look identical to the constraint doing its job.
 */
async function expectRejected(run: () => Promise<unknown>, constraint: string) {
  let thrown: unknown;
  try {
    await run();
  } catch (error) {
    thrown = error;
  }

  expect(
    thrown,
    `expected ${constraint} to reject the statement`,
  ).toBeDefined();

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

beforeAll(async () => {
  // Fail fast and clearly if the suite is pointed at nothing.
  await database.execute(sql`select 1`);
});

/** `zz` is a user-assignable ISO code, so it can never collide with real data. */
const TEST_COUNTRY_CODE = "zz";

/** Removes fixtures in FK order. Safe to run when nothing is there. */
async function cleanupFixtures() {
  await database.execute(
    sql`delete from schools where city_id in
          (select id from cities where country_code = ${TEST_COUNTRY_CODE})`,
  );
  await database.execute(
    sql`delete from cities where country_code = ${TEST_COUNTRY_CODE}`,
  );
  await database.execute(
    sql`delete from countries where code = ${TEST_COUNTRY_CODE}`,
  );
  await database.execute(sql`delete from users where email like 'itest+%'`);
  await database.execute(
    sql`delete from promotion_codes where code like 'ITEST%'`,
  );
}

// Clean first as well as last: a previously aborted run must not wedge the suite.
beforeAll(cleanupFixtures);
afterAll(cleanupFixtures);

describe("users", () => {
  it("treats email uniqueness as case-insensitive", async () => {
    const email = `itest+${randomUUID()}@example.test`;
    await insertUser(email);

    // Same address, different case, must not create a second account.
    await expectRejected(
      () => insertUser(email.toUpperCase()),
      "users_email_unique",
    );
  });
});

describe("guardianships", () => {
  it("refuses a user being their own guardian", async () => {
    const userId = await insertUser(`itest+${randomUUID()}@example.test`);

    await expectRejected(
      () =>
        database.execute(
          sql`insert into guardianships (guardian_user_id, student_user_id)
              values (${userId}, ${userId})`,
        ),
      "guardianships_distinct_parties",
    );
  });

  it("refuses a duplicate guardian/student pair", async () => {
    const guardian = await insertUser(
      `itest+${randomUUID()}@example.test`,
      "parent",
    );
    const student = await insertUser(`itest+${randomUUID()}@example.test`);

    const insertPair = () =>
      database.execute(
        sql`insert into guardianships (guardian_user_id, student_user_id)
            values (${guardian}, ${student})`,
      );

    await insertPair();
    await expectRejected(insertPair, "guardianships_pair_unique");
  });
});

describe("promotion_codes", () => {
  const baseCode = () => `ITEST${randomUUID().slice(0, 8).toUpperCase()}`;

  it("refuses a discount over 100 percent", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into promotion_codes (code, discount_type, discount_value)
              values (${baseCode()}, 'percentage', 10001)`,
        ),
      "promotion_codes_percentage_bounded",
    );
  });

  it("refuses a fixed discount with no currency", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into promotion_codes (code, discount_type, discount_value)
              values (${baseCode()}, 'fixed_amount', 5000)`,
        ),
      "promotion_codes_fixed_needs_currency",
    );
  });

  it("refuses a validity window that ends before it starts", async () => {
    await expectRejected(
      () =>
        database.execute(
          sql`insert into promotion_codes
                (code, discount_type, discount_value, valid_from, valid_until)
              values (${baseCode()}, 'percentage', 1000,
                      '2026-06-01T00:00:00Z', '2026-01-01T00:00:00Z')`,
        ),
      "promotion_codes_validity_ordered",
    );
  });

  it("treats promotion codes as case-insensitive", async () => {
    const code = baseCode();
    const insert = (value: string) =>
      database.execute(
        sql`insert into promotion_codes (code, discount_type, discount_value)
            values (${value}, 'percentage', 1000)`,
      );

    await insert(code);
    await expectRejected(
      () => insert(code.toLowerCase()),
      "promotion_codes_code_unique",
    );
  });
});

describe("school_memberships", () => {
  it("refuses a membership role outside the allowed set", async () => {
    const userId = await insertUser(
      `itest+${randomUUID()}@example.test`,
      "school",
    );
    const countryCode = TEST_COUNTRY_CODE;
    const cityId = randomUUID();
    const schoolId = randomUUID();

    await database.execute(
      sql`insert into countries (code, name_en, slug)
          values (${countryCode}, 'Testland', ${`testland-${cityId}`})
          on conflict (code) do nothing`,
    );
    await database.execute(
      sql`insert into cities (id, country_code, name_en, slug)
          values (${cityId}, ${countryCode}, 'Testville', ${`testville-${cityId}`})`,
    );
    await database.execute(
      sql`insert into schools (id, name, city_id, slug)
          values (${schoolId}, 'Test School', ${cityId}, ${`test-school-${schoolId}`})`,
    );

    await expectRejected(
      () =>
        database.execute(
          sql`insert into school_memberships (school_id, user_id, membership_role)
              values (${schoolId}, ${userId}, 'superuser')`,
        ),
      "school_memberships_role_valid",
    );
  });
});

/** Creates the country/city/school chain the image tests need. */
async function insertSchoolFixture(): Promise<string> {
  const cityId = randomUUID();
  const schoolId = randomUUID();

  await database.execute(
    sql`insert into countries (code, name_en, slug)
        values (${TEST_COUNTRY_CODE}, 'Testland', ${`testland-${cityId}`})
        on conflict (code) do nothing`,
  );
  await database.execute(
    sql`insert into cities (id, country_code, name_en, slug)
        values (${cityId}, ${TEST_COUNTRY_CODE}, 'Testville', ${`testville-${cityId}`})`,
  );
  await database.execute(
    sql`insert into schools (id, name, city_id, slug)
        values (${schoolId}, 'Test School', ${cityId}, ${`test-school-${schoolId}`})`,
  );

  return schoolId;
}

describe("schools cover image", () => {
  it("refuses a cover image with no alt text", async () => {
    const schoolId = await insertSchoolFixture();

    // The trap this guards: a CHECK passes when its expression is NULL, and
    // `length(btrim(null)) > 0` is NULL. Without an explicit `is not null` test
    // in the constraint, this statement succeeds and the school ships an
    // undescribed image.
    await expectRejected(
      () =>
        database.execute(
          sql`update schools set cover_image_url = '/seed/placeholder-campus.svg'
              where id = ${schoolId}`,
        ),
      "schools_cover_image_alt_required",
    );
  });

  it("refuses alt text that is only whitespace", async () => {
    const schoolId = await insertSchoolFixture();

    await expectRejected(
      () =>
        database.execute(
          sql`update schools
              set cover_image_url = '/seed/placeholder-campus.svg',
                  cover_image_alt = '   '
              where id = ${schoolId}`,
        ),
      "schools_cover_image_alt_required",
    );
  });

  it("refuses alt text with no image to describe", async () => {
    const schoolId = await insertSchoolFixture();

    await expectRejected(
      () =>
        database.execute(
          sql`update schools set cover_image_alt = 'orphaned'
              where id = ${schoolId}`,
        ),
      "schools_cover_image_alt_required",
    );
  });

  it("accepts a cover image that has alt text", async () => {
    const schoolId = await insertSchoolFixture();

    await database.execute(
      sql`update schools
          set cover_image_url = '/seed/placeholder-campus.svg',
              cover_image_alt = 'Placeholder image standing in for a photograph.'
          where id = ${schoolId}`,
    );

    const rows = await database.execute(
      sql`select cover_image_alt from schools where id = ${schoolId}`,
    );
    expect(rows[0]?.cover_image_alt).toBe(
      "Placeholder image standing in for a photograph.",
    );
  });
});

describe("school_images", () => {
  it("refuses a gallery image with blank alt text", async () => {
    const schoolId = await insertSchoolFixture();

    await expectRejected(
      () =>
        database.execute(
          sql`insert into school_images (school_id, url, alt)
              values (${schoolId}, '/seed/placeholder-campus.svg', '  ')`,
        ),
      "school_images_alt_not_blank",
    );
  });

  it("refuses a negative position", async () => {
    const schoolId = await insertSchoolFixture();

    await expectRejected(
      () =>
        database.execute(
          sql`insert into school_images (school_id, url, alt, position)
              values (${schoolId}, '/seed/placeholder-campus.svg', 'Alt text', -1)`,
        ),
      "school_images_position_non_negative",
    );
  });

  it("refuses the same photograph twice for one school", async () => {
    const schoolId = await insertSchoolFixture();

    const insertImage = () =>
      database.execute(
        sql`insert into school_images (school_id, url, alt)
            values (${schoolId}, '/seed/placeholder-campus.svg', 'Alt text')`,
      );

    await insertImage();
    await expectRejected(insertImage, "school_images_school_url_unique");
  });

  it("allows two images to share a position, so a gallery can be reordered", async () => {
    const schoolId = await insertSchoolFixture();

    // A unique (school_id, position) would make a swap impossible without
    // deferring the constraint, because the swap passes through a duplicate.
    await database.execute(
      sql`insert into school_images (school_id, url, alt, position) values
          (${schoolId}, '/seed/placeholder-campus.svg', 'First', 0),
          (${schoolId}, '/seed/placeholder-city.svg', 'Second', 0)`,
    );

    const rows = await database.execute(
      sql`select count(*)::int as count from school_images where school_id = ${schoolId}`,
    );
    expect(rows[0]?.count).toBe(2);
  });

  it("removes a school's images when the school is deleted", async () => {
    const schoolId = await insertSchoolFixture();

    await database.execute(
      sql`insert into school_images (school_id, url, alt)
          values (${schoolId}, '/seed/placeholder-campus.svg', 'Alt text')`,
    );
    await database.execute(sql`delete from schools where id = ${schoolId}`);

    const rows = await database.execute(
      sql`select count(*)::int as count from school_images where school_id = ${schoolId}`,
    );
    expect(rows[0]?.count).toBe(0);
  });
});
