import path from "node:path";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import { demoCatalogueAllowed } from "@/lib/env";
import * as schema from "@/server/db/schema";

import { seedCatalogue } from "./seed-catalogue";

export interface PreparedDatabase {
  /** Migrations recorded as applied once this finished. */
  migrationsApplied: number;
  /** Whether the demo catalogue was loaded: only on an empty, brand-new database, and never in production. */
  seeded: boolean;
}

/** An arbitrary constant: the key every deploy's lock is taken on. */
export const DEPLOY_LOCK_KEY = 7_140_025;

/** How long a deploy waits for another deploy's lock before giving up. */
const DEFAULT_LOCK_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Bring the database at `url` up to date with this build of the code
 * (D-0025): apply any migrations not yet applied, then, on a brand-new
 * database only, load the demo catalogue.
 *
 * Safe to run on every deploy, and from two deploys at once:
 * - drizzle's migrator records what it applied in
 *   `drizzle.__drizzle_migrations` and skips those next time;
 * - an advisory lock makes a second, simultaneous deploy wait for the
 *   first instead of racing it through the same DDL (found in review: two
 *   at once failed on a duplicate type), for a bounded time;
 * - "brand-new" means no migration had ever been applied, checked before
 *   migrating. Emptying the catalogue later never brings the demo schools
 *   back (found in review).
 *
 * Uses its own single connection, closed before returning, so a build step
 * does not hold a pool open. The lock is released when it closes.
 */
export async function prepareDatabase(
  url: string,
  { lockTimeoutMs = DEFAULT_LOCK_TIMEOUT_MS } = {},
): Promise<PreparedDatabase> {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  let locked = false;
  try {
    const database = drizzle(client, { schema });
    await acquireDeployLock(database, lockTimeoutMs);
    locked = true;

    const appliedBefore = await appliedMigrations(database);

    await migrate(database, {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });

    const [{ schools }] = await database.execute<{ schools: number }>(
      sql`select count(*)::int as schools from schools`,
    );
    // D-0054: only a non-production environment may load the invented demo
    // schools. A production database, however new, stays empty until real
    // schools are added.
    const seeded =
      appliedBefore === 0 && Number(schools) === 0 && demoCatalogueAllowed();
    if (seeded) await seedCatalogue(database);

    return { migrationsApplied: await appliedMigrations(database), seeded };
  } finally {
    // Released explicitly as well as by closing: behind a pooler, closing
    // this client need not end the server session holding the lock.
    if (locked) {
      await client`select pg_advisory_unlock(${DEPLOY_LOCK_KEY})`.catch(
        () => undefined,
      );
    }
    await client.end();
  }
}

/**
 * Take the deploy lock, waiting for another deploy for at most
 * `timeoutMs`. Polls `pg_try_advisory_lock` rather than blocking in
 * `pg_advisory_lock`: a lock left behind on a pooled connection would
 * otherwise hang every later deploy with no end (found in review).
 */
export async function acquireDeployLock(
  database: ReturnType<typeof drizzle<typeof schema>>,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const [{ locked }] = await database.execute<{ locked: boolean }>(
      sql`select pg_try_advisory_lock(${DEPLOY_LOCK_KEY}) as locked`,
    );
    if (locked) return;
    if (Date.now() >= deadline) {
      throw new Error(
        "Another deploy has held the database setup lock for too long. " +
          "If no other deploy is running, the lock was left behind (this " +
          "can happen when DATABASE_URL points at a connection pooler): " +
          "use the provider's direct connection URL, or restart the " +
          "database, then redeploy.",
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

/**
 * Release the deploy lock taken by `acquireDeployLock` on the same
 * connection. Never throws: a failed release must not hide the real result
 * (closing the connection ends the session and frees the lock anyway).
 */
export async function releaseDeployLock(
  database: ReturnType<typeof drizzle<typeof schema>>,
): Promise<void> {
  await database
    .execute(sql`select pg_advisory_unlock(${DEPLOY_LOCK_KEY})`)
    .catch(() => undefined);
}

/** How many migrations are recorded as applied; 0 on a new database. */
async function appliedMigrations(
  database: ReturnType<typeof drizzle<typeof schema>>,
): Promise<number> {
  // Two statements, because Postgres resolves table names before running
  // any of a statement: a count from a missing table fails outright.
  const [table] = await database.execute<{ name: string | null }>(
    sql`select to_regclass('drizzle.__drizzle_migrations')::text as name`,
  );
  if (!table?.name) return 0;
  const [{ applied }] = await database.execute<{ applied: number }>(
    sql`select count(*)::int as applied from drizzle.__drizzle_migrations`,
  );
  return Number(applied);
}
