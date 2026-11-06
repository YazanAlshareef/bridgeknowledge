/**
 * The I/O shell of `.github/workflows/catalogue-load.yml`. Subcommands,
 * each a thin wrapper over the pure rules in `catalogue-load-lib.ts`:
 *
 *   tsx scripts/catalogue-load.ts inputs
 *       Validates the dispatch inputs only. Needs no secret (runs before the
 *       owner's approval).
 *   tsx scripts/catalogue-load.ts check
 *       Validates the inputs again, picks the database from the mode, checks
 *       its address and that it fits the mode (a backup mode never points at
 *       the live host; production also needs a backup on another host).
 *       Registers ::add-mask:: for the host, user and password.
 *   tsx scripts/catalogue-load.ts expected <file>
 *       Prints how many schools the file will publish (for the post-check).
 *   tsx scripts/catalogue-load.ts run <file>
 *       Runs `pnpm db:import-catalogue` with the exact arguments for the mode,
 *       as an argument array (the approval phrase has spaces; no shell quoting).
 *   tsx scripts/catalogue-load.ts scrub <in> <out>
 *       Copies a log with every secret address, password, user and host removed.
 *
 * Nothing here prints a connection string, a password or a host.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

import { parseCatalogueFile } from "@/server/domain/catalogue-import";

import { hostFromHostOnly } from "./catalogue-import-guard";
import {
  databaseUrlProblem,
  hostConflict,
  importerArgs,
  LOAD_MODES,
  scrubSecrets,
  validateLoadInputs,
  type LoadMode,
} from "./catalogue-load-lib";
import { selectTargetDatabase } from "./catalogue-target";

const out = (line: string) => process.stdout.write(`${line}\n`);

const env = process.env;

function inputs() {
  return {
    mode: env.LOAD_MODE ?? "",
    approval: env.LOAD_APPROVAL ?? "",
    confirmBackupExists: env.LOAD_CONFIRM_BACKUP ?? "",
    dataRef: env.LOAD_DATA_REF ?? "",
  };
}

function fail(messages: string[]): never {
  for (const message of messages) console.error(`::error::${message}`);
  process.exit(1);
}

function checkedInputs(): { mode: LoadMode; dataRef: string } {
  const given = inputs();
  const problems = validateLoadInputs(given);
  if (problems.length > 0) fail(problems);
  return {
    mode: LOAD_MODES.find((m) => m === given.mode) as LoadMode,
    dataRef: given.dataRef,
  };
}

function inputsOnly(): void {
  const { mode, dataRef } = checkedInputs();
  out(`Inputs accepted. Mode: ${mode}. Data commit: ${dataRef}.`);
}

/** Masks every piece of the address that could be quoted on its own. */
function maskAddress(databaseUrl: string): string {
  const u = new URL(databaseUrl);
  for (const piece of [
    u.hostname,
    u.username,
    u.password,
    safeDecode(u.password),
    safeDecode(u.username),
  ]) {
    if (piece.length >= 4) out(`::add-mask::${piece}`);
  }
  return u.hostname;
}

function check(): void {
  const { mode, dataRef } = checkedInputs();

  const productionHost = hostFromHostOnly(env.CATALOGUE_PRODUCTION_HOST ?? "");
  if (productionHost === null) {
    fail([
      "CATALOGUE_PRODUCTION_HOST must be set, and must be only the host of the live database (no user, password, scheme or path).",
    ]);
  }
  out(`::add-mask::${productionHost}`);

  const backupUrl = env.CATALOGUE_BACKUP_DATABASE_URL ?? "";
  // Mask both addresses before anything can be quoted. A secret that is not an
  // address is reported below without its value.
  for (const secret of [
    backupUrl,
    env.CATALOGUE_PRODUCTION_DATABASE_URL ?? "",
  ]) {
    try {
      maskAddress(secret);
    } catch {
      // reported by the checks below
    }
  }

  const problems: string[] = [];
  const verify = (url: string, as: LoadMode, name: string) => {
    const problem = databaseUrlProblem(url);
    if (problem) {
      problems.push(`${name}: ${problem}`);
      return;
    }
    const conflict = hostConflict(as, new URL(url).hostname, productionHost);
    if (conflict) problems.push(conflict);
  };

  let target: string;
  try {
    // Throws (naming the secret, no value) when the chosen one is empty.
    selectTargetDatabase(env);
    target = env.DATABASE_URL ?? "";
  } catch (error) {
    return fail([error instanceof Error ? error.message : "No database."]);
  }
  verify(
    target,
    mode,
    mode === "apply-on-production"
      ? "CATALOGUE_PRODUCTION_DATABASE_URL"
      : "CATALOGUE_BACKUP_DATABASE_URL",
  );
  if (mode === "apply-on-production") {
    // The rollback must exist: a backup secret that is set, valid and on
    // another host than the live one (its migrations are checked separately).
    if (backupUrl.trim() === "") {
      problems.push(
        "Production needs CATALOGUE_BACKUP_DATABASE_URL set too (the backup branch is the rollback).",
      );
    } else {
      verify(backupUrl, "dry-run-on-backup", "CATALOGUE_BACKUP_DATABASE_URL");
    }
  }
  if (problems.length > 0) fail(problems);

  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `mode=${mode}\n`);
  out(`Inputs accepted. Mode: ${mode}. Data commit: ${dataRef}.`);
}

/** How many schools the file will publish; the post-check compares it with the database. */
function expected(file: string | undefined): void {
  if (!file) fail(["expected needs a catalogue file path."]);
  const parsed = parseCatalogueFile(JSON.parse(readFileSync(file, "utf8")));
  if (parsed.fileProblems.length > 0 || parsed.invalid.length > 0) {
    fail(["The catalogue file has problems; the importer would refuse it."]);
  }
  const count = parsed.rows.length;
  if (env.GITHUB_OUTPUT) {
    appendFileSync(env.GITHUB_OUTPUT, `count=${count}\n`);
  }
  out(`The file will publish ${count} school(s).`);
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function run(file: string | undefined): void {
  const mode = LOAD_MODES.find((m) => m === env.LOAD_MODE);
  if (!mode || !file) fail(["run needs LOAD_MODE and a catalogue file path."]);
  // `check` already accepted these inputs. The importer sees the ONE chosen
  // address (not the other secret) and is told whether this is a backup run,
  // so its own guard refuses the live host in a backup run, with or without
  // --apply.
  const childEnv: NodeJS.ProcessEnv = { ...env };
  try {
    selectTargetDatabase(childEnv);
  } catch (error) {
    return fail([error instanceof Error ? error.message : "No database."]);
  }
  childEnv.CATALOGUE_IMPORT_TARGET =
    mode === "apply-on-production" ? "production" : "backup";
  const result = spawnSync(
    "pnpm",
    ["db:import-catalogue", ...importerArgs(mode, file)],
    { stdio: "inherit", env: childEnv },
  );
  process.exit(result.status ?? 1);
}

function scrub(inFile: string | undefined, outFile: string | undefined): void {
  if (!inFile || !outFile) fail(["scrub needs an input and an output path."]);
  const text = readFileSync(inFile, "utf8");
  const secrets = [
    env.DATABASE_URL,
    env.CATALOGUE_BACKUP_DATABASE_URL,
    env.CATALOGUE_PRODUCTION_DATABASE_URL,
    env.CATALOGUE_PRODUCTION_HOST,
  ];
  writeFileSync(outFile, scrubSecrets(text, secrets));
}

const [command, a, b] = process.argv.slice(2);
if (command === "inputs") inputsOnly();
else if (command === "check") check();
else if (command === "expected") expected(a);
else if (command === "run") run(a);
else if (command === "scrub") scrub(a, b);
else
  fail([
    "Usage: catalogue-load.ts inputs | check | expected <file> | run <file> | scrub <in> <out>",
  ]);
