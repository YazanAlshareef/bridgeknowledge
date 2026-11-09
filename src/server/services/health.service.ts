import { sql } from "drizzle-orm";

import journal from "../../../drizzle/meta/_journal.json";

import { db } from "@/server/db/client";
import { serverEnv } from "@/lib/env";

/** How many migrations this build of the code expects to have been applied. */
const EXPECTED_MIGRATIONS = journal.entries.length;

export interface DatabaseCheck {
  /**
   * `not_configured`: `DATABASE_URL` is missing or invalid in this
   * environment. `error`: it is set, but the database did not answer.
   */
  status: "ok" | "error" | "not_configured";
  latencyMs: number | null;
}

export interface MigrationsCheck {
  /**
   * `pending`: the database answers but is missing migrations, so pages
   * that read the missing tables fail. `unknown`: the database could not be
   * asked.
   */
  status: "ok" | "pending" | "unknown";
  applied: number | null;
  expected: number;
}

/** Whole numbers only: how many schools are on show and how many are archived. */
export interface CatalogueCounts {
  publishedSchools: number;
  archivedSchools: number;
}

export interface HealthReport {
  status: "ok" | "degraded";
  checks: { database: DatabaseCheck; migrations: MigrationsCheck };
  /** Read after the checks pass; absent when it could not be read. */
  catalogue?: CatalogueCounts | null;
}

/** The report with the catalogue counts attached (never changes the verdict). */
export function withCatalogue(
  report: HealthReport,
  catalogue: CatalogueCounts | null,
): HealthReport {
  return { ...report, catalogue };
}

/**
 * Turn the two raw checks into a report. Pure, so every combination is unit
 * tested without a database.
 */
export function summariseHealth(
  database: DatabaseCheck,
  migrations: { applied: number; expected: number } | null,
): HealthReport {
  const migrationsCheck: MigrationsCheck = migrations
    ? {
        status: migrations.applied >= migrations.expected ? "ok" : "pending",
        applied: migrations.applied,
        expected: migrations.expected,
      }
    : { status: "unknown", applied: null, expected: EXPECTED_MIGRATIONS };

  return {
    status:
      database.status === "ok" && migrationsCheck.status === "ok"
        ? "ok"
        : "degraded",
    checks: { database, migrations: migrationsCheck },
  };
}

/**
 * What the public endpoint says: the verdict and, per check, only whether it
 * passed. The latency and the migration counts stay out of it. They describe
 * the deployment and help nobody but someone probing it; the status words are
 * enough to tell a deploy that is missing a database from one that is missing
 * a migration.
 */
export interface PublicHealthReport {
  status: HealthReport["status"];
  checks: {
    database: { status: DatabaseCheck["status"] };
    migrations: { status: MigrationsCheck["status"] };
  };
  /** Only the two counts: lets a deploy be checked without a login. */
  catalogue?: CatalogueCounts;
}

export function publicHealth(report: HealthReport): PublicHealthReport {
  return {
    status: report.status,
    checks: {
      database: { status: report.checks.database.status },
      migrations: { status: report.checks.migrations.status },
    },
    ...(report.catalogue ? { catalogue: report.catalogue } : {}),
  };
}

/**
 * Liveness/readiness probe, and the first thing to open when a deploy shows
 * an error page (see README, "Deploying").
 *
 * It answers three questions, in order: is the database configured, does it
 * answer, and has every migration been applied? A reachable database with
 * no tables used to report `ok` here while every page failed.
 *
 * A failed check is reported as `degraded` rather than thrown, because an
 * orchestrator needs a response body to act on. Error text is logged but
 * never returned: it can contain the connection string.
 */
export async function getHealth(): Promise<HealthReport> {
  try {
    serverEnv();
  } catch {
    // The message names the variables, never their values; still, only the
    // status leaves the server.
    console.error("[health] DATABASE_URL is missing or invalid");
    return summariseHealth({ status: "not_configured", latencyMs: null }, null);
  }

  const startedAt = performance.now();
  try {
    await db().execute(sql`select 1`);
  } catch (caught) {
    console.error("[health] database check failed", caught);
    return summariseHealth({ status: "error", latencyMs: null }, null);
  }
  const database: DatabaseCheck = {
    status: "ok",
    latencyMs: Math.round(performance.now() - startedAt),
  };

  try {
    // Two queries, because Postgres resolves every table name in a statement
    // before running it: a `count(*)` from a table that does not exist fails
    // even inside a branch that would never run. `to_regclass` is null, not
    // an error, when drizzle-kit has never run against this database.
    const [table] = await db().execute<{ name: string | null }>(
      sql`select to_regclass('drizzle.__drizzle_migrations')::text as name`,
    );
    let applied = 0;
    if (table?.name) {
      const [row] = await db().execute<{ applied: number }>(
        sql`select count(*)::int as applied from drizzle.__drizzle_migrations`,
      );
      applied = Number(row?.applied ?? 0);
    }
    const report = summariseHealth(database, {
      applied,
      expected: EXPECTED_MIGRATIONS,
    });
    return report.checks.migrations.status === "ok"
      ? withCatalogue(report, await catalogueCounts())
      : report;
  } catch (caught) {
    console.error("[health] migrations check failed", caught);
    return summariseHealth(database, null);
  }
}

/**
 * Published and archived school counts, or null when they cannot be read. A
 * failure here never turns the health check red: it is extra information.
 */
async function catalogueCounts(): Promise<CatalogueCounts | null> {
  try {
    const [row] = await db().execute<{ published: number; archived: number }>(
      sql`select
            count(*) filter (where status = 'published')::int as published,
            count(*) filter (where status = 'archived')::int as archived
          from schools`,
    );
    return {
      publishedSchools: Number(row?.published ?? 0),
      archivedSchools: Number(row?.archived ?? 0),
    };
  } catch (caught) {
    console.error("[health] catalogue counts failed", caught);
    return null;
  }
}
