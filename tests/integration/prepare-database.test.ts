import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { serverEnv } from "@/lib/env";
import { db } from "@/server/db/client";

import journal from "../../drizzle/meta/_journal.json";
import { DEPLOY_LOCK_KEY, prepareDatabase } from "../../scripts/database-setup";
import { seedCatalogue } from "../../scripts/seed-catalogue";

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

async function freshDatabaseUrl(): Promise<string> {
  const fresh = `bk_prepare_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  await db().execute(sql.raw(`create database ${fresh}`));
  const target = new URL(serverEnv().DATABASE_URL);
  target.pathname = `/${fresh}`;
  return target.toString();
}

async function schoolCount(at = url): Promise<number> {
  const client = postgres(at, { max: 1, onnotice: () => {} });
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

afterEach(() => vi.unstubAllEnvs());

describe("production never loads the demo schools (D-0054)", () => {
  it(
    "a brand-new production database is migrated and left with NO schools",
    { timeout: 60_000 },
    async () => {
      vi.stubEnv("VERCEL_ENV", "production");
      const fresh = await freshDatabaseUrl();

      expect(await prepareDatabase(fresh)).toEqual({
        migrationsApplied: journal.entries.length,
        seeded: false,
      });
      expect(await schoolCount(fresh)).toBe(0);
    },
  );

  it(
    "a preview build still loads them, so previews have something to show",
    { timeout: 60_000 },
    async () => {
      vi.stubEnv("VERCEL_ENV", "preview");
      vi.stubEnv("NODE_ENV", "production");
      const fresh = await freshDatabaseUrl();

      expect((await prepareDatabase(fresh)).seeded).toBe(true);
      expect(await schoolCount(fresh)).toBeGreaterThan(0);
    },
  );

  it("seedCatalogue itself refuses in production, so `pnpm db:seed` cannot do it either", async () => {
    for (const env of [
      { VERCEL_ENV: "production" },
      { NODE_ENV: "production", VERCEL_ENV: "" },
    ]) {
      vi.unstubAllEnvs();
      for (const [key, value] of Object.entries(env)) {
        vi.stubEnv(key, value);
      }
      const fresh = await freshDatabaseUrl();
      const client = postgres(fresh, { max: 1, onnotice: () => {} });
      try {
        await migrate(drizzle(client), { migrationsFolder: "drizzle" });
        await expect(seedCatalogue(drizzle(client))).rejects.toThrow(
          /Refusing to load the demo catalogue/,
        );
        const [row] = await client`select count(*)::int as n from schools`;
        expect(Number(row.n)).toBe(0);
      } finally {
        await client.end();
      }
    }
  });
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

  it(
    "never seeds a database that was set up before, even with no schools",
    { timeout: 60_000 },
    async () => {
      // The catalogue is seeded once, on a brand-new database. An operator
      // who later removes every demo school must not see them come back on
      // the next deploy (found in review).
      const existing = await freshDatabaseUrl();
      const client = postgres(existing, { max: 1, onnotice: () => {} });
      try {
        await migrate(drizzle(client), { migrationsFolder: "drizzle" });
      } finally {
        await client.end();
      }

      expect(await prepareDatabase(existing)).toEqual({
        migrationsApplied: journal.entries.length,
        seeded: false,
      });
      expect(await schoolCount(existing)).toBe(0);
    },
  );

  it(
    "lets only one of two simultaneous deploys migrate at a time",
    { timeout: 90_000 },
    async () => {
      const racing = await freshDatabaseUrl();
      const results = await Promise.all([
        prepareDatabase(racing),
        prepareDatabase(racing),
      ]);

      expect(results.map((r) => r.migrationsApplied)).toEqual([
        journal.entries.length,
        journal.entries.length,
      ]);
      // Exactly one of them seeded.
      expect(results.filter((r) => r.seeded)).toHaveLength(1);
    },
  );

  it(
    "gives up with a clear message when the lock is never released",
    { timeout: 30_000 },
    async () => {
      // Behind a transaction-mode pooler a session lock can outlive its
      // deploy on a pooled connection. Waiting forever would hang every
      // later deploy; it must fail, and say why (found in review).
      const holder = postgres(url, { max: 1, onnotice: () => {} });
      try {
        await holder`select pg_advisory_lock(${DEPLOY_LOCK_KEY})`;
        await expect(
          prepareDatabase(url, { lockTimeoutMs: 1_500 }),
        ).rejects.toThrow(/another deploy/i);
      } finally {
        await holder.end();
      }
    },
  );
});
