/**
 * Check that a restored copy of the database is whole (docs/BACKUP_RESTORE.md).
 *
 *   pnpm db:restore-check --save before.json      # reading of the source
 *   pnpm db:restore-check --compare before.json   # the copy, against it
 *   pnpm db:restore-check                         # the copy on its own
 *
 * Reads DATABASE_URL, like every script here: set it to the database you mean
 * for this one command, e.g. `DATABASE_URL='postgresql://...' pnpm db:restore-check`.
 * A value set that way wins over `.env.local`.
 *
 * Read-only: one READ ONLY transaction, counts and timestamps only. Exit code 0
 * when the copy is usable, 1 when it is not, 2 for a usage mistake.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { db } from "@/server/db/client";

import {
  checkReading,
  readDatabase,
  type DatabaseReading,
} from "./restore-check-lib";

function argument(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) {
    console.error(`${flag} needs a file name.`);
    process.exit(2);
  }
  return value;
}

/** Plain output for a person reading a terminal. */
function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

async function main(): Promise<void> {
  const save = argument("--save");
  const compare = argument("--compare");

  const reading = await readDatabase(db());
  const tables = Object.keys(reading.rows).length;
  say(
    `Read ${tables} tables; migrations ${reading.migrations.applied} of ${reading.migrations.expected}; ` +
      `${reading.publishedSchools} published schools.`,
  );

  if (save) {
    writeFileSync(save, `${JSON.stringify(reading, null, 2)}\n`);
    say(`Saved to ${save}. It holds counts and dates only, no personal data.`);
  }

  const before = compare
    ? (JSON.parse(readFileSync(compare, "utf8")) as DatabaseReading)
    : undefined;
  const result = checkReading(reading, before);

  say(`Newest row in this database: ${result.newestRow ?? "none"}`);
  if (before) say(`Compared with the reading taken ${before.takenAt}.`);
  for (const note of result.notes) say(`  note: ${note}`);
  for (const problem of result.problems) say(`  PROBLEM: ${problem}`);
  say(result.ok ? "RESULT: usable copy." : "RESULT: NOT usable as it is.");
  process.exit(result.ok ? 0 : 1);
}

main().catch((error: unknown) => {
  // The name only: a connection error's message can carry the host.
  console.error(
    "Could not read the database:",
    error instanceof Error ? error.name : typeof error,
  );
  process.exit(1);
});
