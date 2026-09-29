import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import postgres from "postgres";
import { beforeAll, describe, expect, it } from "vitest";

import { serverEnv } from "@/lib/env";
import { db } from "@/server/db/client";

import journal from "../../drizzle/meta/_journal.json";
import { prepareDatabase } from "../../scripts/database-setup";

/**
 * The production build step (D-0025), against a brand-new database: the
 * situation of a first deploy, where every table is missing.
 *
 * Each run creates its own uniquely named database and leaves it in place.
 * It is small, and in CI the whole Postgres container is discarded after
 * the run.
 */

const name = `bk_prepare_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
let url: string;

async function schoolCount(): Promise<number> {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const [row] = await client`select count(*)::int as n from schools`;
    return Number(row.n);
  } finally {
    await client.end();
  }
}

beforeAll(async () => {
  await db().execute(sql.raw(`create database ${name}`));
  const target = new URL(serverEnv().DATABASE_URL);
  target.pathname = `/${name}`;
  url = target.toString();
});

describe("prepareDatabase", () => {
  it(
    "migrates an empty database and loads the demo catalogue",
    { timeout: 60_000 },
    async () => {
      expect(await prepareDatabase(url)).toEqual({
        migrationsApplied: journal.entries.length,
        seeded: true,
      });
      expect(await schoolCount()).toBeGreaterThan(0);
    },
  );

  it("changes nothing when run again", { timeout: 60_000 }, async () => {
    const before = await schoolCount();

    expect(await prepareDatabase(url)).toEqual({
      migrationsApplied: journal.entries.length,
      seeded: false,
    });
    expect(await schoolCount()).toBe(before);
  });

  it(
    "never puts back a demo school that was removed",
    { timeout: 60_000 },
    async () => {
      // The seed fills only an empty catalogue. Once the catalogue has been
      // changed, a deploy must not undo that.
      const client = postgres(url, { max: 1, onnotice: () => {} });
      try {
        await client`update schools set slug = slug || '-renamed' where id = (select id from schools order by slug limit 1)`;
      } finally {
        await client.end();
      }
      const before = await schoolCount();

      expect((await prepareDatabase(url)).seeded).toBe(false);
      expect(await schoolCount()).toBe(before);
    },
  );
});
