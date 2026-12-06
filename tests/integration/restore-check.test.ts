import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { db } from "@/server/db/client";

import {
  EXPECTED_MIGRATIONS,
  checkReading,
  readDatabase,
} from "../../scripts/restore-check-lib";

describe("readDatabase against the test database", () => {
  it("counts every table, records every migration and judges the copy usable", async () => {
    const reading = await readDatabase(db());
    expect(reading.migrations).toEqual({
      applied: EXPECTED_MIGRATIONS,
      expected: EXPECTED_MIGRATIONS,
    });
    expect(Object.keys(reading.rows).length).toBeGreaterThan(50);

    const [schools] = await db().execute<{ n: number; published: number }>(
      sql`select count(*)::int as n,
                 count(*) filter (where status = 'published')::int as published
            from schools`,
    );
    expect(reading.rows.schools).toBe(schools!.n);
    expect(reading.publishedSchools).toBe(schools!.published);
    expect(reading.newest).toHaveProperty("schools");

    // The suite seeds the catalogue first, so this database is a usable copy
    // of itself.
    const result = checkReading(reading, reading);
    expect(result.problems).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("reads inside a read-only transaction, so it is safe on the live database", async () => {
    const real = db();
    const configs: unknown[] = [];
    const watched = new Proxy(real, {
      get(target, key, receiver) {
        if (key !== "transaction") return Reflect.get(target, key, receiver);
        return (run: never, config: unknown) => {
          configs.push(config);
          return target.transaction(run, config as never);
        };
      },
    });
    await readDatabase(watched);
    expect(configs).toEqual([{ accessMode: "read only" }]);

    // And Postgres refuses a write in that kind of transaction.
    await expect(
      real.transaction(
        async (tx) => {
          await tx.execute(sql`update schools set slug = slug where false`);
        },
        { accessMode: "read only" },
      ),
    ).rejects.toThrow();
  });
});
