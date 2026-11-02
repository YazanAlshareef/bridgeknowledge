import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { ShortlistService } from "@/server/services/shortlist.service";

/**
 * A student's saved school that has since been archived stays in their list
 * (their data is kept) but says so: the API carries `school.status`, and no
 * price line is returned for it.
 */

const database = db();
const PREFIX = "itest-0024-sl-";
const userId = randomUUID();
const actor: Actor = {
  kind: "user",
  userId,
  role: "student",
  schoolIds: [],
  guardedStudentIds: [],
};

async function cleanup() {
  await database.execute(
    sql`delete from schools where slug like ${PREFIX + "%"}`,
  );
  await database.execute(
    sql`delete from cities where slug like ${PREFIX + "%"}`,
  );
  await database.execute(sql`delete from countries where code = 'zy'`);
  await database.execute(sql`delete from users where id = ${userId}`);
}

beforeAll(async () => {
  await cleanup();
  await database.execute(
    sql`insert into users (id, email, role) values (${userId}, ${"itest0024+sl@example.test"}, 'student'::user_role)`,
  );
  await database.execute(
    sql`insert into countries (code, name_en, slug) values ('zy', 'Testland Two', ${PREFIX + "c"})`,
  );
  const [city] = await database.execute(
    sql`insert into cities (country_code, name_en, slug) values ('zy', 'Town', ${PREFIX + "town"}) returning id`,
  );
  for (const [slug, status] of [
    ["live", "published"],
    ["gone", "archived"],
  ] as const) {
    const [school] = await database.execute(
      sql`insert into schools (slug, name, city_id, status) values (${PREFIX + slug}, ${"School " + slug}, ${city!.id}, ${status}) returning id`,
    );
    await database.execute(
      sql`insert into courses (school_id, slug, name, course_type, price_amount_minor, price_currency, status)
          values (${school!.id}, 'c', 'C', 'general_english', 20000, 'EUR', ${status})`,
    );
    await database.execute(
      sql`insert into shortlist_items (user_id, school_id) values (${userId}, ${school!.id})`,
    );
  }
});
afterAll(cleanup);

describe("ShortlistService.list with an archived school", () => {
  it("keeps the saved row, labels its status, and returns no price for it", async () => {
    const entries = await new ShortlistService().list(actor);
    const bySlug = new Map(entries.map((e) => [e.school.slug, e]));

    expect(bySlug.get(`${PREFIX}gone`)?.school.status).toBe("archived");
    expect(bySlug.get(`${PREFIX}gone`)?.prices).toEqual([]);
    expect(bySlug.get(`${PREFIX}live`)?.school.status).toBe("published");
    expect(bySlug.get(`${PREFIX}live`)?.prices).toHaveLength(1);
  });
});
