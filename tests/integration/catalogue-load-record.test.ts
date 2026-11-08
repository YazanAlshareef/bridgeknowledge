import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { systemActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  parseCatalogueFile,
  type ParsedCatalogue,
} from "@/server/domain/catalogue-import";
import { CatalogueImportService } from "@/server/services/catalogue-import.service";

/**
 * The one-shot record of a catalogue load (D-0067): `afterApplied` runs inside
 * the import's own transaction, so the `catalogue_loads` row and the data
 * commit together or not at all. Uses the synthetic fixture and a throwaway
 * country, like catalogue-import.test.ts.
 */

const database = db();
const service = new CatalogueImportService();
const actor = systemActor("catalogue-load-record-test");
const COUNTRY = "zz";
const PREFIX = "itest-0024-";
const SHA = "d".repeat(64);

const parsed = (): ParsedCatalogue =>
  parseCatalogueFile(
    JSON.parse(
      readFileSync("tests/fixtures/catalogue/schools.fixture.json", "utf8"),
    ),
  );

type Hook = NonNullable<Parameters<typeof service.run>[2]["afterApplied"]>;

const record: Hook = async (tx) => {
  await tx.execute(
    sql`insert into catalogue_loads (file_sha256, published_count, archived_demo_count) values (${SHA}, 2, 0)`,
  );
};

async function count(table: string, where = sql`true`): Promise<number> {
  const rows = await database.execute(
    sql`select count(*)::int as n from ${sql.raw(table)} where ${where}`,
  );
  return (rows[0] as { n: number }).n;
}

const recorded = () => count("catalogue_loads", sql`file_sha256 = ${SHA}`);
const fixtureSchools = () => count("schools", sql`slug like ${PREFIX + "%"}`);

async function cleanup() {
  await database.execute(
    sql`delete from catalogue_loads where file_sha256 = ${SHA}`,
  );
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
    sql`insert into countries (code, name_en, slug) values (${COUNTRY}, 'Testland', 'itest-0067-testland')`,
  );
});
afterAll(cleanup);

const apply = (extra: Partial<Parameters<typeof service.run>[2]> = {}) =>
  service.run(actor, parsed(), {
    apply: true,
    publish: false,
    archiveDemo: false,
    ...extra,
  });

describe("afterApplied: the record of a load", () => {
  it("runs inside the import's transaction: the record and the data commit together", async () => {
    await apply({ afterApplied: record });
    expect(await recorded()).toBe(1);
    expect(await fixtureSchools()).toBe(2);
  });

  it("a failing hook rolls the whole import back: no data and no record", async () => {
    await expect(
      apply({
        afterApplied: async (tx, report) => {
          await record(tx, report);
          throw new Error("hook failed");
        },
      }),
    ).rejects.toThrow(/hook failed/);
    expect(await recorded()).toBe(0);
    expect(await fixtureSchools()).toBe(0);
  });

  it("a failing import leaves no record", async () => {
    const bad = parsed();
    bad.rows[1]!.latitude = "95.000000";
    await expect(
      service.run(actor, bad, {
        apply: true,
        publish: false,
        archiveDemo: false,
        afterApplied: record,
      }),
    ).rejects.toThrow();
    expect(await recorded()).toBe(0);
  });

  it("is never called by a dry run", async () => {
    await service.run(actor, parsed(), {
      apply: false,
      publish: false,
      archiveDemo: false,
      afterApplied: record,
    });
    expect(await recorded()).toBe(0);
    expect(await fixtureSchools()).toBe(0);
  });

  it("the table refuses a malformed sha256 and a second row for the same file", async () => {
    await expect(
      database.execute(
        sql`insert into catalogue_loads (file_sha256) values ('not-a-hash')`,
      ),
    ).rejects.toThrow();
    await database.execute(
      sql`insert into catalogue_loads (file_sha256) values (${SHA})`,
    );
    await expect(
      database.execute(
        sql`insert into catalogue_loads (file_sha256) values (${SHA})`,
      ),
    ).rejects.toThrow();
  });
});
