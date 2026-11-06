/**
 * The pure rules behind `.github/workflows/catalogue-load.yml`. No I/O and no
 * `process` access, so every rule that keeps the workflow safe is unit-tested
 * here instead of living as untested shell in the YAML.
 *
 * Nothing here ever returns a connection string, a host, a user or a password.
 */
import { APPROVAL_PHRASE, endpointKey } from "./catalogue-import-guard";

export { databaseUrlProblem } from "./catalogue-import-guard";

export const LOAD_MODES = [
  "dry-run-on-backup",
  "apply-on-backup",
  "apply-on-production",
] as const;
export type LoadMode = (typeof LOAD_MODES)[number];

export interface LoadInputs {
  mode: string;
  approval: string;
  confirmBackupExists: string;
  dataRef: string;
}

/**
 * data_ref is a full commit SHA, never a branch or tag name (those move after
 * the owner looked). The workflow also checks it is an ancestor of main.
 */
const COMMIT_SHA = /^[0-9a-f]{40}$/;

/** Every reason the dispatch inputs are refused (empty = accepted). */
export function validateLoadInputs(inputs: LoadInputs): string[] {
  const problems: string[] = [];
  const mode = LOAD_MODES.find((m) => m === inputs.mode);
  if (!mode) {
    problems.push(`mode must be one of: ${LOAD_MODES.join(", ")}.`);
  }
  if (inputs.approval !== APPROVAL_PHRASE) {
    problems.push(
      `approval must be exactly "${APPROVAL_PHRASE}" (same case, no extra characters).`,
    );
  }
  if (mode === "apply-on-production" && inputs.confirmBackupExists !== "yes") {
    problems.push(
      "apply-on-production needs confirm_backup_exists=yes: cut the Neon backup branch first (docs/catalogue/LOAD_RUNBOOK.md, step 2).",
    );
  }
  if (!COMMIT_SHA.test(inputs.dataRef)) {
    problems.push(
      "data_ref must be the full 40-character commit SHA (lower-case hex) of a commit already on main.",
    );
  }
  return problems;
}

/**
 * The importer's arguments, exactly as docs/catalogue/LOAD_RUNBOOK.md shows
 * them. Production is the one command with `--apply`; a dry run is only ever
 * run on the backup.
 */
export function importerArgs(mode: LoadMode, file: string): string[] {
  const dryRun = [
    "--file",
    file,
    "--publish",
    "--archive-demo",
    "--allow-remote-host",
    "--approval",
    APPROVAL_PHRASE,
  ];
  return mode === "dry-run-on-backup" ? dryRun : [...dryRun, "--apply"];
}

/**
 * The one database address a run may use, chosen by mode from two explicit
 * secrets (no `a && b || c` expression in the YAML). Fails, naming no value,
 * when the chosen secret is empty.
 */
export function selectDatabaseUrl(
  mode: string,
  secrets: { backup: string | undefined; production: string | undefined },
): { url: string } | { problem: string } {
  const known = LOAD_MODES.find((m) => m === mode);
  if (!known) return { problem: "The mode is not one of the known modes." };
  const chosen =
    known === "apply-on-production" ? secrets.production : secrets.backup;
  if (!chosen || chosen.trim() === "") {
    return {
      problem:
        known === "apply-on-production"
          ? "CATALOGUE_PRODUCTION_DATABASE_URL is empty or missing."
          : "CATALOGUE_BACKUP_DATABASE_URL is empty or missing.",
    };
  }
  return { url: chosen };
}

/**
 * Why the target database does not fit the chosen mode, or null. A backup mode
 * must NOT point at the live host (a wrong secret would otherwise write to
 * production); production mode must point at it and nothing else. Messages
 * never contain a host.
 */
export function hostConflict(
  mode: LoadMode,
  databaseHost: string,
  productionHost: string,
): string | null {
  if (!databaseHost.trim() || !productionHost.trim()) {
    return "The database host or CATALOGUE_PRODUCTION_HOST is not set, so the target cannot be told apart from the live database.";
  }
  const same = endpointKey(databaseHost) === endpointKey(productionHost);
  if (mode === "apply-on-production") {
    return same
      ? null
      : "The production database secret is not the live database (its host differs from CATALOGUE_PRODUCTION_HOST).";
  }
  return same
    ? "The backup database secret points at the live database. A backup mode must run on a copy: fix CATALOGUE_BACKUP_DATABASE_URL."
    : null;
}

/** Fragments shorter than this are never scrubbed: they would erase ordinary words. */
const MIN_SECRET_FRAGMENT = 4;

/**
 * Remove every trace of each secret address from `text`: the address itself,
 * its password, its user name and its host (raw and URL-decoded). Longest
 * fragments first, so a host is not half-replaced by a shorter fragment.
 */
export function scrubSecrets(
  text: string,
  secrets: readonly (string | undefined)[],
): string {
  const fragments = new Set<string>();
  const add = (value: string | undefined) => {
    if (value && value.length >= MIN_SECRET_FRAGMENT) fragments.add(value);
  };
  for (const secret of secrets) {
    if (!secret) continue;
    add(secret);
    try {
      const u = new URL(secret);
      add(u.password);
      add(u.username);
      add(u.hostname);
      for (const part of [u.password, u.username]) {
        try {
          add(decodeURIComponent(part));
        } catch {
          // a bad escape: the raw form above is all there is
        }
      }
    } catch {
      // not a URL (a bare host or token): the whole value is scrubbed above
    }
  }
  let out = text;
  for (const fragment of [...fragments].sort((a, b) => b.length - a.length)) {
    out = out.split(fragment).join("[hidden]");
  }
  return out;
}

export interface JournalEntry {
  idx: number;
  tag: string;
  when: number;
}

/** Migrations the catalogue load needs before the importer may run. */
export const REQUIRED_MIGRATIONS = [
  "0024_catalogue_provenance",
  "0025_enrolment_fee_published",
] as const;

/**
 * Required migrations that are not recorded in the database. Compares the
 * journal's `when` stamps with the recorded `created_at` values (how drizzle
 * records them). Fails closed: a tag missing from the journal is "missing".
 */
export function missingMigrations(
  journal: readonly JournalEntry[],
  recordedCreatedAt: readonly (number | string)[],
): string[] {
  const recorded = new Set(recordedCreatedAt.map((v) => Number(v)));
  return REQUIRED_MIGRATIONS.filter((tag) => {
    const entry = journal.find((e) => e.tag === tag);
    return !entry || !recorded.has(entry.when);
  });
}

/**
 * A database failure message, with the one hint an owner can act on: Neon's
 * pooled connection string refuses the read-only startup option the post-check
 * sets. The message passes through otherwise (the caller never prints the
 * error object, which can echo the address).
 */
export function explainDatabaseFailure(message: string): string {
  return /unsupported startup parameter/i.test(message)
    ? "The database refused the read-only startup option. Use the DIRECT (non-pooled) connection string (in Neon's Connect dialog, switch Connection pooling off) and try again."
    : message;
}
