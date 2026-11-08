/**
 * Read-only checks around a catalogue load. Every query runs inside
 * `SET TRANSACTION READ ONLY`, so the database itself refuses a write: this
 * script cannot change anything even if edited carelessly.
 *
 *   tsx scripts/catalogue-postcheck.ts --migrations
 *       Fails unless migrations 0024 and 0025 are recorded (run BEFORE the
 *       importer).
 *   tsx scripts/catalogue-postcheck.ts --after-apply
 *       Counts published and archived schools and fails on any violation in
 *       `catalogue-postcheck-rules.ts` (run AFTER an apply).
 *
 * The database is chosen from LOAD_MODE (or CATALOGUE_TARGET) and the two
 * explicit secrets, and the connection itself starts with
 * default_transaction_read_only=on. --after-apply also needs
 * CATALOGUE_EXPECTED_PUBLISHED (what the data file will publish).
 *
 * Prints the masked host only. Exit 0 = clean, 1 = a violation or a failure.
 */
import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";

import { serverEnv } from "@/lib/env";
import { db } from "@/server/db/client";

import { hostLabel } from "./catalogue-import-guard";
import {
  explainDatabaseFailure,
  missingMigrations,
  type JournalEntry,
} from "./catalogue-load-lib";
import { selectTargetDatabase } from "./catalogue-target";
import { collectPostcheckFacts } from "./catalogue-postcheck-facts";
import { evaluatePostcheck } from "./catalogue-postcheck-rules";

const out = (line: string) => process.stdout.write(`${line}\n`);

type Rows = Record<string, unknown>[];

async function readOnly<T>(
  work: (query: (q: ReturnType<typeof sql>) => Promise<Rows>) => Promise<T>,
): Promise<T> {
  return db().transaction(async (tx) => {
    await tx.execute(sql`set transaction read only`);
    return work(async (q) => (await tx.execute(q)) as unknown as Rows);
  });
}

async function migrationsCheck(): Promise<number> {
  const journal = (
    JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8")) as {
      entries: JournalEntry[];
    }
  ).entries;
  const recorded = await readOnly((q) =>
    q(sql`select created_at from drizzle.__drizzle_migrations`),
  );
  const missing = missingMigrations(
    journal,
    recorded.map((r) => r.created_at as number | string),
  );
  if (missing.length > 0) {
    console.error(
      `::error::Migrations not recorded in this database: ${missing.join(", ")}. Apply them first (docs/catalogue/LOAD_RUNBOOK.md, step 1). Nothing was loaded.`,
    );
    return 1;
  }
  out("Migrations 0024 and 0025 are recorded.");
  return 0;
}

async function afterApplyCheck(): Promise<number> {
  const facts = await readOnly(collectPostcheckFacts);

  const expectedRaw = process.env.CATALOGUE_EXPECTED_PUBLISHED;
  const expectedPublished =
    expectedRaw !== undefined && /^\d+$/.test(expectedRaw)
      ? Number(expectedRaw)
      : undefined;
  if (expectedPublished === undefined) {
    console.error(
      "::error::CATALOGUE_EXPECTED_PUBLISHED is missing or not a number.",
    );
    return 1;
  }
  const result = evaluatePostcheck(facts, {
    expectDemoArchived: true,
    expectedPublished,
  });
  out(result.summary.join("\n"));
  for (const w of result.warnings) out(`::warning::${w}`);
  if (result.violations.length > 0) {
    for (const v of result.violations) console.error(`::error::${v}`);
    return 1;
  }
  out("Post-check clean: no violations.");
  return 0;
}

async function main(): Promise<number> {
  const mode = process.argv[2];
  if (mode !== "--migrations" && mode !== "--after-apply") {
    console.error("Usage: catalogue-postcheck.ts --migrations | --after-apply");
    return 2;
  }
  try {
    // Chooses the database from the mode and starts the connection read-only.
    selectTargetDatabase(process.env, { readOnly: true });
  } catch (error) {
    console.error(
      `::error::${error instanceof Error ? error.message : "No database."}`,
    );
    return 1;
  }
  out(
    `Database: ${hostLabel(new URL(serverEnv().DATABASE_URL).hostname)} (read-only connection)`,
  );
  return mode === "--migrations" ? migrationsCheck() : afterApplyCheck();
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    // Never print the error object whole: a driver error can echo the address.
    console.error(
      "Post-check failed:",
      error instanceof Error
        ? explainDatabaseFailure(error.message)
        : "unknown error",
    );
    process.exit(1);
  });
