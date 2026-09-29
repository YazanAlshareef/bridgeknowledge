import path from "node:path";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import * as schema from "@/server/db/schema";

import { seedCatalogue } from "./seed-catalogue";

export interface PreparedDatabase {
  /** Migrations recorded as applied once this finished. */
  migrationsApplied: number;
  /** Whether the demo catalogue was loaded, which happens only when empty. */
  seeded: boolean;
}

/** An arbitrary constant: the key every deploy's lock is taken on. */
const DEPLOY_LOCK_KEY = 7_140_025;

/**
 * Bring the database at `url` up to date with this build of the code
 * (D-0025): apply any migrations not yet applied, then, on a brand-new
 * database only, load the demo catalogue.
 *
 * Safe to run on every deploy, and from two deploys at once:
 * - drizzle's migrator records what it applied in
 *   `drizzle.__drizzle_migrations` and skips those next time;
 * - a session-level advisory lock makes a second, simultaneous deploy wait
 *   for the first instead of racing it through the same DDL (found in
 *   review: two at once failed on a duplicate type);
 * - "brand-new" means no migration had ever been applied, checked before
 *   migrating. Emptying the catalogue later never brings the demo schools
 *   back (found in review).
 *
 * Uses its own single connection, closed before returning, so a build step
 * does not hold a pool open. The lock is released when it closes.
 */
export async function prepareDatabase(url: string): Promise<PreparedDatabase> {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const database = drizzle(client, { schema });
    await database.execute(sql`select pg_advisory_lock(${DEPLOY_LOCK_KEY})`);

    const appliedBefore = await appliedMigrations(database);

    await migrate(database, {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });

    const [{ schools }] = await database.execute<{ schools: number }>(
      sql`select count(*)::int as schools from schools`,
    );
    const seeded = appliedBefore === 0 && Number(schools) === 0;
    if (seeded) await seedCatalogue(database);

    return { migrationsApplied: await appliedMigrations(database), seeded };
  } finally {
    await client.end();
  }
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
