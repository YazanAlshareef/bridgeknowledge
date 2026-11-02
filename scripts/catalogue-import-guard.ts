/**
 * Safety rules for `pnpm db:import-catalogue`. Pure functions: the environment
 * is passed in, nothing is read from `process` here, and no message ever
 * contains a password or user name.
 *
 * - A local database is allowed without ceremony (dry-run is the default).
 * - Any other host needs BOTH `--allow-remote-host` and
 *   `CATALOGUE_IMPORT_ALLOW_REMOTE=1`, and the live database's host named in
 *   `CATALOGUE_PRODUCTION_HOST` so the script can recognise and refuse it.
 * - The live database additionally needs the owner's exact words, passed as
 *   `--approval "APPROVE CATALOGUE LOAD"`, even for a dry run.
 */

export const APPROVAL_PHRASE = "APPROVE CATALOGUE LOAD";

const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
  "::1",
  "postgres",
  "db",
]);

export interface ImportArgs {
  file: string;
  apply: boolean;
  publish: boolean;
  archiveDemo: boolean;
  allowRemoteHost: boolean;
  approval: string | null;
}

/** Parse flags. Unknown flags are errors; no `--apply` means dry-run. */
export function parseArgs(
  argv: readonly string[],
): { args: ImportArgs } | { problem: string } {
  const args: ImportArgs = {
    file: "data/catalogue/schools.merged.json",
    apply: false,
    publish: false,
    archiveDemo: false,
    allowRemoteHost: false,
    approval: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]!;
    switch (flag) {
      case "--apply":
        args.apply = true;
        break;
      case "--publish":
        args.publish = true;
        break;
      case "--archive-demo":
        args.archiveDemo = true;
        break;
      case "--allow-remote-host":
        args.allowRemoteHost = true;
        break;
      case "--file":
      case "--approval": {
        const value = argv[++i];
        if (value === undefined || value.startsWith("--")) {
          return { problem: `${flag} needs a value.` };
        }
        if (flag === "--file") args.file = value;
        else args.approval = value;
        break;
      }
      default:
        return { problem: `Unknown option ${flag}.` };
    }
  }
  return { args };
}

/** `ep-x-123-pooler.eu.aws.neon.tech` and `ep-x-123.eu.aws.neon.tech` are one endpoint. */
export function endpointKey(host: string): string {
  return host.toLowerCase().replace(/-pooler(?=\.)/, "");
}

/** A bare host (optional port) and nothing else; null otherwise. Never echoed. */
export function hostFromHostOnly(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  if (!/^[a-z0-9.-]+(:\d+)?$/.test(trimmed)) return null;
  return trimmed.replace(/:\d+$/, "");
}

export function maskHost(host: string): string {
  if (host.length <= 18) return host;
  return `${host.slice(0, 7)}…${host.slice(-14)}`;
}

export function isLocalHost(host: string): boolean {
  return LOCAL_HOSTS.has(host.toLowerCase());
}

/** Why this run may NOT go ahead against `databaseUrl`, or null when it may. */
export function importProblem(
  databaseUrl: string,
  args: Pick<ImportArgs, "allowRemoteHost" | "approval">,
  env: Record<string, string | undefined>,
): string | null {
  let host: string;
  try {
    host = new URL(databaseUrl).hostname.toLowerCase();
  } catch {
    return "Refusing to run: the database address does not read as a URL.";
  }
  if (isLocalHost(host)) return null;

  const shown = maskHost(host);
  if (!args.allowRemoteHost || env.CATALOGUE_IMPORT_ALLOW_REMOTE !== "1") {
    return (
      `Refusing to run against ${shown}: it is not a local database. ` +
      "A remote database needs BOTH the --allow-remote-host flag and CATALOGUE_IMPORT_ALLOW_REMOTE=1."
    );
  }

  const named = env.CATALOGUE_PRODUCTION_HOST;
  if (!named || named.trim() === "") {
    return (
      "Refusing to run against a remote database: CATALOGUE_PRODUCTION_HOST is not set. " +
      "Set it to the HOST of the live database (host only, no user or password) so this script can recognise and refuse it."
    );
  }
  const liveHost = hostFromHostOnly(named);
  if (liveHost === null) {
    return "Refusing to run: CATALOGUE_PRODUCTION_HOST must be only a host (no user, password, scheme, path or query).";
  }
  if (
    endpointKey(liveHost) === endpointKey(host) &&
    args.approval !== APPROVAL_PHRASE
  ) {
    return (
      `Refusing to run against ${shown}: that is the live database. ` +
      `It needs the owner's exact words, passed as --approval "${APPROVAL_PHRASE}". See docs/catalogue/LOAD_RUNBOOK.md.`
    );
  }
  return null;
}
