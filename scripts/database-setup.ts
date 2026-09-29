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

/**
 * Bring the database at `url` up to date with this build of the code
 * (D-0025): apply any migrations not yet applied, then load the demo
 * catalogue if, and only if, there are no schools at all.
 *
 * Safe to run on every deploy. drizzle's migrator records what it applied
 * in `drizzle.__drizzle_migrations` and skips those next time, and the
 * catalogue check means a catalogue someone has changed is never refilled.
 *
 * Uses its own single connection, closed before returning, so a build step
 * does not hold a pool open.
 */
export async function prepareDatabase(url: string): Promise<PreparedDatabase> {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const database = drizzle(client, { schema });

    await migrate(database, {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });

    const [{ applied }] = await database.execute<{ applied: number }>(
      sql`select count(*)::int as applied from drizzle.__drizzle_migrations`,
    );
    const [{ schools }] = await database.execute<{ schools: number }>(
      sql`select count(*)::int as schools from schools`,
    );

    const seeded = Number(schools) === 0;
    if (seeded) await seedCatalogue(database);

    return { migrationsApplied: Number(applied), seeded };
  } finally {
    await client.end();
  }
}
