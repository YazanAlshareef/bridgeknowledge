/**
 * The first half of `pnpm vercel-build` (D-0025): set up the production
 * database, then `next build` runs.
 *
 * - Outside Vercel production (local builds, CI, preview deploys) it does
 *   nothing. A preview of an unmerged branch must never change the
 *   production database.
 * - In production it fails the build, in plain words, when the database is
 *   not configured. A failed build keeps the last working site live; a
 *   successful build against no database shipped a site that failed on
 *   every page.
 * - Otherwise it applies migrations. It never loads the demo schools in
 *   production (D-0054): a new production database starts with an empty
 *   catalogue, not 20 invented schools (scripts/database-setup.ts).
 * - After the migrations, and only in production, it loads the real catalogue
 *   if (and only if) the owner set BOTH CATALOGUE_LOAD_APPROVAL and
 *   CATALOGUE_LOAD_SHA256 in Vercel (D-0067, scripts/catalogue-deploy.ts).
 *   Without them it logs one line and carries on.
 */
import { migrationDatabaseUrl, vercelEnvironment } from "@/lib/env";

import { runCatalogueDeployLoad } from "./catalogue-deploy";
import { prepareDatabase } from "./database-setup";

const HOW_TO_FIX = `
The production database is not set up, so this deploy was stopped.

  1. In Vercel, open the project, then Storage, and create a Neon (Postgres)
     database. Connect it to this project with "Production" ticked. That
     adds DATABASE_URL for you.
  2. If Settings > Environment Variables already has a DATABASE_URL that
     looks like postgres://user:pass@db.example.com:5432/app, delete it:
     that is an example, not a database.
  3. Redeploy.

Details (variable names only, never values):`;

async function main(): Promise<void> {
  const environment = vercelEnvironment();
  if (environment !== "production") {
    console.warn(
      `[prepare-database] Skipped: not a Vercel production build (VERCEL_ENV=${environment ?? "unset"}).`,
    );
    return;
  }

  let migrationUrl: string;
  try {
    migrationUrl = migrationDatabaseUrl();
  } catch (error) {
    console.error(HOW_TO_FIX, (error as Error).message);
    process.exit(1);
  }

  const result = await prepareDatabase(migrationUrl);
  console.warn(
    `[prepare-database] ${result.migrationsApplied} migrations applied; ` +
      (result.seeded
        ? "empty catalogue, demo schools loaded."
        : "no demo schools loaded (production never loads them); the catalogue is left as it is."),
  );

  try {
    await runCatalogueDeployLoad({ url: migrationUrl, env: process.env });
  } catch (error) {
    // The message only (already scrubbed): never the whole error object,
    // whose stack and cause can carry what the scrubbing removed.
    console.error(
      "[catalogue-load] Failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    // A connection error can carry the host; it never carries the password.
    console.error("[prepare-database] Failed:", error);
    process.exit(1);
  });
