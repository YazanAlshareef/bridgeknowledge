import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { systemActor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import { parseCatalogueFile } from "@/server/domain/catalogue-import";
import { CatalogueImportService } from "@/server/services/catalogue-import.service";

/**
 * The file may carry a `countries` block so a first load can create countries
 * the database never had (sg, ph, za...). Existing countries are never touched.
 */

const database = db();
const service = new CatalogueImportService();
const actor = systemActor("catalogue-countries-test");
const PREFIX = "itest-0024-";

type Loose = Record<string, unknown>;
function file(countries: Loose[] | undefined, country = "zx"): Loose {
  const base = JSON.parse(
    readFileSync("tests/fixtures/catalogue/schools.fixture.json", "utf8"),
  );
  const alpha = base.schools[0];
  return {
    version: 1,
    cities: [
      { countryCode: country, slug: `${PREFIX}cx`, nameEn: "Cx", nameAr: null },
    ],
    ...(countries ? { countries } : {}),
    schools: [{ ...alpha, country, citySlug: `${PREFIX}cx`, city: "Cx" }],
  };
}
const run = (f: Loose, apply = true) =>
  service.run(actor, parseCatalogueFile(f), {
    apply,
    publish: false,
    archiveDemo: false,
  });
const countryCount = async () =>
  (
    await database.execute(
      sql`select count(*)::int as n from countries where code in ('zx','zw')`,
    )
  )[0]!.n as number;

async function cleanup() {
  await database.execute(
    sql`delete from schools where slug like ${PREFIX + "%"}`,
  );
  await database.execute(
    sql`delete from cities where slug like ${PREFIX + "%"}`,
  );
  await database.execute(sql`delete from countries where code in ('zx','zw')`);
}
beforeEach(cleanup);
afterAll(cleanup);

const zx = {
  code: "zx",
  slug: `${PREFIX}zx`,
  nameEn: "Zedland",
  nameAr: "زيدلاند",
};

describe("countries block", () => {
  it("creates a missing country, idempotently", async () => {
    const first = await run(file([zx]));
    expect(first.countriesCreated).toEqual(["zx"]);
    expect(first.lines).toContain("CREATE country zx");
    const row = (
      await database.execute(
        sql`select name_en, name_ar, is_study_destination from countries where code = 'zx'`,
      )
    )[0];
    expect(row).toMatchObject({
      name_en: "Zedland",
      name_ar: "زيدلاند",
      is_study_destination: true,
    });

    const second = await run(file([zx]));
    expect(second.countriesCreated).toEqual([]);
    expect(second.lines).toEqual([]);
    expect(await countryCount()).toBe(1);
  });

  it("never renames or alters an existing country", async () => {
    await database.execute(
      sql`insert into countries (code, name_en, slug) values ('zx', 'Original', ${PREFIX + "orig"})`,
    );
    const report = await run(file([{ ...zx, nameEn: "Renamed" }]));
    expect(report.countriesCreated).toEqual([]);
    const row = (
      await database.execute(
        sql`select name_en, slug from countries where code = 'zx'`,
      )
    )[0];
    expect(row).toMatchObject({ name_en: "Original", slug: `${PREFIX}orig` });
  });

  it("a dry run lists 'CREATE country' and writes nothing", async () => {
    const report = await run(file([zx]), false);
    expect(report.mode).toBe("DRY-RUN");
    expect(report.lines).toContain("CREATE country zx");
    expect(await countryCount()).toBe(0);
  });

  it("a ready row whose country is in neither the database nor the block fails before any write", async () => {
    await expect(run(file(undefined))).rejects.toMatchObject({
      code: "validation_failed",
      message: expect.stringMatching(/country "zx"/),
    });
    expect(await countryCount()).toBe(0);
    const schools = await database.execute(
      sql`select count(*)::int as n from schools where slug like ${PREFIX + "%"}`,
    );
    expect(schools[0]!.n).toBe(0);
  });

  it("a block that lists some other country does not satisfy the row", async () => {
    await expect(
      run(file([{ code: "zw", slug: `${PREFIX}zw`, nameEn: "Zwland" }])),
    ).rejects.toMatchObject({ code: "validation_failed" });
    expect(await countryCount()).toBe(0);
  });
});
