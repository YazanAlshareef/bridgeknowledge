/**
 * Safety rules for `pnpm db:import-catalogue`. Pure functions: the environment
 * is passed in, nothing is read from `process` here, and no message ever
 * contains a password or user name.
 *
 * - A local database (localhost, 127.0.0.1, ::1) needs no ceremony; dry run is
 *   the default.
 * - ANY other host needs `--allow-remote-host`, `CATALOGUE_IMPORT_ALLOW_REMOTE=1`,
 *   the live database's host named in `CATALOGUE_PRODUCTION_HOST`, AND the
 *   owner's exact words as `--approval "APPROVE CATALOGUE LOAD"`: a backup
 *   branch is a real database too.
 * - The live host can only be loaded with `--apply`. A dry run executes the
 *   writes inside a transaction and rolls back, so it needs write grants and
 *   takes locks: it runs on the Neon BACKUP BRANCH (a copy), never on live.
 */

export const APPROVAL_PHRASE = "APPROVE CATALOGUE LOAD";

// WHATWG URL reports an IPv6 host with its brackets, so both spellings count.
// The compose service names ("postgres", "db") are NOT local: they could be
// anything on a shared network.
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export interface ImportArgs {
  file: string;
  apply: boolean;
  publish: boolean;
  archiveDemo: boolean;
  allowRemoteHost: boolean;
  approval: string | null;
  /** Refuse to publish fewer than this many rows together with --archive-demo. */
  minPublished: number;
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
    minPublished: 10,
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
      case "--min-published": {
        const value = argv[++i];
        if (value === undefined || !/^\d+$/.test(value)) {
          return { problem: "--min-published needs a whole number." };
        }
        args.minPublished = Number(value);
        break;
      }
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

/**
 * Query options a Neon address legitimately carries, each with the values
 * accepted. Anything else (host, hostaddr, options, sslmode=disable, ...) is refused.
 */
const ALLOWED_QUERY: Record<string, readonly string[]> = {
  sslmode: ["require", "verify-full", "verify-ca"],
  channel_binding: ["require", "prefer", "disable"],
};

/** A plain DNS name with at least one dot: no trailing dot, comma list, %-escape or brackets. */
const REMOTE_HOSTNAME = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/**
 * Why a remote database address is not accepted, or null. Strict on purpose: a
 * host the driver reads differently from the guard (a trailing dot, a comma
 * list of hosts, a `host=` query option) would let a run reach a database the
 * host comparison never saw. The message never quotes any part of the address.
 */
export function databaseUrlProblem(databaseUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    return "the database address does not read as a URL.";
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    return "the database address must start with postgresql://.";
  }
  if (!REMOTE_HOSTNAME.test(url.hostname)) {
    return "the database host must be one plain lower-case DNS name (no trailing dot, list of hosts, escapes or brackets).";
  }
  // A numeric last label would make the "name" an IPv4 literal.
  if (/^\d+$/.test(url.hostname.split(".").pop()!)) {
    return "the database host must be a DNS name, not an IP address.";
  }
  for (const [key, value] of url.searchParams) {
    if (!ALLOWED_QUERY[key]?.includes(value)) {
      return "the database address may only carry sslmode=require|verify-full|verify-ca and channel_binding.";
    }
  }
  return null;
}

/**
 * How a database is named in any output: a local host as it is, a remote one
 * only as "a remote database". No part of a remote host is ever printed.
 */
export function hostLabel(host: string): string {
  return isLocalHost(host) ? host : "a remote database";
}

export function isLocalHost(host: string): boolean {
  return LOCAL_HOSTS.has(host.toLowerCase());
}

/** Why this run may NOT go ahead against `databaseUrl`, or null when it may. */
export function importProblem(
  databaseUrl: string,
  args: Pick<ImportArgs, "allowRemoteHost" | "approval" | "apply">,
  env: Record<string, string | undefined>,
): string | null {
  let host: string;
  try {
    host = new URL(databaseUrl).hostname.toLowerCase();
  } catch {
    return "Refusing to run: the database address does not read as a URL.";
  }
  if (isLocalHost(host)) return null;

  const shown = hostLabel(host);
  if (!args.allowRemoteHost || env.CATALOGUE_IMPORT_ALLOW_REMOTE !== "1") {
    return (
      `Refusing to run against ${shown}: it is not a local database. ` +
      "A remote database needs BOTH the --allow-remote-host flag and CATALOGUE_IMPORT_ALLOW_REMOTE=1."
    );
  }

  const addressProblem = databaseUrlProblem(databaseUrl);
  if (addressProblem)
    return `Refusing to run against ${shown}: ${addressProblem}`;

  const named = env.CATALOGUE_PRODUCTION_HOST;
  if (!named || named.trim() === "") {
    return (
      `Refusing to run against ${shown}: CATALOGUE_PRODUCTION_HOST is not set. ` +
      "Set it to the HOST of the live database (host only, no user or password) so this script can recognise and refuse it."
    );
  }
  const liveHost = hostFromHostOnly(named);
  if (liveHost === null) {
    return `Refusing to run against ${shown}: CATALOGUE_PRODUCTION_HOST must be only a host (no user, password, scheme, path or query).`;
  }
  if (args.approval !== APPROVAL_PHRASE) {
    return (
      `Refusing to run against ${shown}: a remote database needs the owner's exact words, ` +
      `passed as --approval "${APPROVAL_PHRASE}". See docs/catalogue/LOAD_RUNBOOK.md.`
    );
  }
  const isLive = endpointKey(liveHost) === endpointKey(host);
  if (isLive && env.CATALOGUE_IMPORT_TARGET === "backup") {
    return (
      `Refusing to run against ${shown}: this run was started for the BACKUP copy but the database is the live one ` +
      "(with or without --apply)."
    );
  }
  if (isLive && !args.apply) {
    return (
      `Refusing a dry run on ${shown}: that is the live database. A dry run executes the writes and rolls back, ` +
      "so it needs write grants and takes locks. Run the dry run on the Neon backup branch, then --apply here."
    );
  }
  return null;
}

/**
 * Whether the plan makes sense given how many rows the file will load. Refuses
 * an empty load, and refuses `--archive-demo` unless the same run also
 * publishes at least `minPublished` rows (archiving the demo schools while
 * publishing nothing would leave the site empty).
 */
export function loadPlanProblem(
  args: Pick<ImportArgs, "archiveDemo" | "publish" | "minPublished">,
  readyRows: number,
): string | null {
  if (readyRows === 0) {
    return "The file has no ready rows, so there is nothing to load. Nothing was written.";
  }
  if (args.archiveDemo) {
    if (!args.publish) {
      return "Refusing --archive-demo without --publish: archiving the demo schools while the new ones stay drafts would leave the site empty.";
    }
    if (readyRows < args.minPublished) {
      return `Refusing --archive-demo: only ${readyRows} ready rows would be published and at least ${args.minPublished} are required (--min-published).`;
    }
  }
  return null;
}
