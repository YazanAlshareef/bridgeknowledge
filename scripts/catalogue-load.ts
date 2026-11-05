/**
 * The I/O shell of `.github/workflows/catalogue-load.yml`. Three subcommands,
 * each a thin wrapper over the pure rules in `catalogue-load-lib.ts`:
 *
 *   tsx scripts/catalogue-load.ts check
 *       Validates the dispatch inputs and that the target database fits the
 *       mode (a backup mode never points at the live host). Registers
 *       ::add-mask:: for the host, user and password so GitHub hides them.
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

import { hostFromHostOnly } from "./catalogue-import-guard";
import {
  hostConflict,
  importerArgs,
  LOAD_MODES,
  scrubSecrets,
  validateLoadInputs,
  type LoadMode,
} from "./catalogue-load-lib";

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

function check(): void {
  const given = inputs();
  const problems = validateLoadInputs(given);
  if (problems.length > 0) fail(problems);
  const mode = LOAD_MODES.find((m) => m === given.mode) as LoadMode;

  const databaseUrl = env.DATABASE_URL ?? "";
  let databaseHost = "";
  try {
    const u = new URL(databaseUrl);
    databaseHost = u.hostname;
    // GitHub masks the whole secret; also mask the pieces that could be quoted
    // on their own. The directive hides the value, it does not print it.
    for (const piece of [
      u.hostname,
      u.username,
      u.password,
      safeDecode(u.password),
      safeDecode(u.username),
    ]) {
      if (piece.length >= 4) out(`::add-mask::${piece}`);
    }
  } catch {
    fail([
      "The database secret for this mode is missing or is not an address.",
    ]);
  }
  const productionHost = hostFromHostOnly(env.CATALOGUE_PRODUCTION_HOST ?? "");
  if (productionHost === null) {
    fail([
      "CATALOGUE_PRODUCTION_HOST must be set, and must be only the host of the live database (no user, password, scheme or path).",
    ]);
  }
  out(`::add-mask::${productionHost}`);
  const conflict = hostConflict(mode, databaseHost, productionHost);
  if (conflict) fail([conflict]);

  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `mode=${mode}\n`);
  out(`Inputs accepted. Mode: ${mode}. Data ref: ${given.dataRef}.`);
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
  // `check` already accepted these inputs; the env vars the importer's own
  // guard reads are set by the workflow, not here.
  const result = spawnSync(
    "pnpm",
    ["db:import-catalogue", ...importerArgs(mode, file)],
    { stdio: "inherit", env },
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
if (command === "check") check();
else if (command === "run") run(a);
else if (command === "scrub") scrub(a, b);
else fail(["Usage: catalogue-load.ts check | run <file> | scrub <in> <out>"]);
