/**
 * What `pnpm db:restore-check` reads from a database, and how two readings
 * are compared (docs/BACKUP_RESTORE.md, D-0072).
 *
 * The question a restore drill has to answer is "is the copy whole?", and a
 * person can only answer it with numbers: are all the tables there, are all
 * the migrations recorded, how many rows does each table hold, and what is
 * the newest row (which says what moment the copy is from). This reads exactly
 * that, inside a READ ONLY transaction, so it is safe to point at the live
 * database to take the "before" reading.
 *
 * It reads counts and timestamps only: no row content, so the output holds no
 * personal data and can be pasted into a ticket.
 */
import { sql } from "drizzle-orm";

import journal from "../drizzle/meta/_journal.json";

import type { db as dbFactory } from "@/server/db/client";

type Database = ReturnType<typeof dbFactory>;

export interface DatabaseReading {
  takenAt: string;
  migrations: { applied: number; expected: number };
  /** Row count of every table in the `public` schema, by name. */
  rows: Record<string, number>;
  /** Newest `created_at` per table that has one, ISO, or null when empty. */
  newest: Record<string, string | null>;
  publishedSchools: number;
}

export const EXPECTED_MIGRATIONS = journal.entries.length;

/** Postgres identifiers from the catalogue are quoted, never interpolated raw. */
function ident(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

export async function readDatabase(
  database: Database,
): Promise<DatabaseReading> {
  return database.transaction(
    async (tx) => {
      const tables = await tx.execute<{
        name: string;
        has_created_at: boolean;
      }>(
        sql`select t.table_name as name,
                   exists (
                     select 1 from information_schema.columns c
                      where c.table_schema = 'public'
                        and c.table_name = t.table_name
                        and c.column_name = 'created_at'
                   ) as has_created_at
              from information_schema.tables t
             where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
             order by t.table_name`,
      );

      const rows: Record<string, number> = {};
      const newest: Record<string, string | null> = {};
      for (const table of tables) {
        const select = table.has_created_at
          ? `select count(*)::int as n, max(created_at) as newest from ${ident(table.name)}`
          : `select count(*)::int as n from ${ident(table.name)}`;
        const [row] = await tx.execute<{
          n: number;
          newest?: Date | string | null;
        }>(sql.raw(select));
        rows[table.name] = Number(row?.n ?? 0);
        if (table.has_created_at) {
          const value = row?.newest ?? null;
          newest[table.name] =
            value === null ? null : new Date(value).toISOString();
        }
      }

      const [registry] = await tx.execute<{ name: string | null }>(
        sql`select to_regclass('drizzle.__drizzle_migrations')::text as name`,
      );
      let applied = 0;
      if (registry?.name) {
        const [row] = await tx.execute<{ n: number }>(
          sql`select count(*)::int as n from drizzle.__drizzle_migrations`,
        );
        applied = Number(row?.n ?? 0);
      }

      let publishedSchools = 0;
      if ("schools" in rows) {
        const [row] = await tx.execute<{ n: number }>(
          sql`select count(*)::int as n from schools where status = 'published'`,
        );
        publishedSchools = Number(row?.n ?? 0);
      }

      return {
        takenAt: new Date().toISOString(),
        migrations: { applied, expected: EXPECTED_MIGRATIONS },
        rows,
        newest,
        publishedSchools,
      };
    },
    { accessMode: "read only" },
  );
}

export interface CheckResult {
  ok: boolean;
  /** Failures: the copy is not usable as it is. */
  problems: string[];
  /** Differences a person should look at; expected when the copy is older. */
  notes: string[];
  /** The newest row anywhere: roughly the moment the copy is from. */
  newestRow: string | null;
}

function latest(reading: DatabaseReading): string | null {
  const values = Object.values(reading.newest).filter(
    (v): v is string => v !== null,
  );
  return values.length ? values.sort().at(-1)! : null;
}

/**
 * Is `restored` a usable copy, and how does it differ from `before` (a reading
 * of the source taken earlier)? Without `before` only the copy's own health is
 * judged.
 */
export function checkReading(
  restored: DatabaseReading,
  before?: DatabaseReading,
): CheckResult {
  const problems: string[] = [];
  const notes: string[] = [];

  const { applied, expected } = restored.migrations;
  if (applied < expected) {
    problems.push(
      `Migrations: ${applied} of ${expected} recorded. The copy is from before the current code; the site would fail on missing tables.`,
    );
  } else if (applied > expected) {
    notes.push(
      `Migrations: ${applied} recorded, this code knows ${expected}. The copy is newer than this checkout.`,
    );
  }

  if (Object.keys(restored.rows).length === 0) {
    problems.push("No tables at all in the public schema.");
  } else if (!("schools" in restored.rows)) {
    problems.push("The schools table is missing.");
  } else if (restored.publishedSchools === 0) {
    problems.push(
      "No published schools: visitors would see an empty catalogue.",
    );
  }

  if (before) {
    for (const table of Object.keys(before.rows).sort()) {
      if (!(table in restored.rows)) {
        problems.push(`Table ${table} is missing from the copy.`);
        continue;
      }
      const was = before.rows[table]!;
      const now = restored.rows[table]!;
      if (was !== now) {
        notes.push(
          `${table}: ${was} rows before, ${now} in the copy (${now - was >= 0 ? "+" : ""}${now - was}).`,
        );
      }
    }
    for (const table of Object.keys(restored.rows).sort()) {
      if (!(table in before.rows))
        notes.push(`Table ${table} is only in the copy.`);
    }
  }

  return {
    ok: problems.length === 0,
    problems,
    notes,
    newestRow: latest(restored),
  };
}
