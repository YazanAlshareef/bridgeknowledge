/**
 * The safety rules for `pnpm db:rehearse` (docs/MIGRATION_REHEARSAL.md).
 *
 * The rehearsal applies the unapplied migrations to a COPY of the production
 * database (a Neon branch). These pure functions decide whether the address
 * it was given may be used, and keep the address out of every message.
 */

/** Hosts a rehearsal may run against: this machine, and Neon branches. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Environment variables that name the real (production) database. */
const PRODUCTION_URL_VARIABLES = [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_URL",
  "POSTGRES_URL_NON_POOLING",
] as const;

/** `ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech` and `ep-cool-name-123456.eu-central-1...` are one endpoint. */
export function endpointKey(host: string): string {
  return host.toLowerCase().replace(/-pooler(?=\.)/, "");
}

function hostOf(url: string | undefined): string | null {
  if (!url || url.trim() === "") return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/**
 * A bare host (optionally with a port), lower-cased; null when the value carries
 * anything else (a user, a password, a scheme, a path or a query). The value is
 * never echoed back.
 */
export function hostFromHostOnly(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  if (!/^[a-z0-9.-]+(:\d+)?$/.test(trimmed)) return null;
  return trimmed.replace(/:\d+$/, "");
}

/**
 * Why the rehearsal address may NOT be used, or null when it may. Never
 * includes the address, the user name or the password.
 */
export function rehearsalProblem(
  env: Record<string, string | undefined>,
): string | null {
  const raw = env.REHEARSAL_DATABASE_URL;
  if (!raw || raw.trim() === "") {
    return "REHEARSAL_DATABASE_URL is not set. It must be the connection string of the Neon BRANCH made for this rehearsal.";
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return "REHEARSAL_DATABASE_URL does not read as a database address.";
  }
  if (!/^postgres(ql)?:$/.test(parsed.protocol)) {
    return "REHEARSAL_DATABASE_URL must start with postgres:// or postgresql://.";
  }
  const host = parsed.hostname.toLowerCase();
  const key = endpointKey(host);
  if (!LOCAL_HOSTS.has(host) && !host.endsWith(".neon.tech")) {
    return `Refusing to run: the host ${maskHost(host)} is neither this machine nor a Neon host.`;
  }
  const real = PRODUCTION_URL_VARIABLES.map((name) => ({
    name,
    host: hostOf(env[name]),
  }));
  for (const candidate of real) {
    if (candidate.host && endpointKey(candidate.host) === key) {
      return `Refusing to run: the rehearsal host is the same endpoint as ${candidate.name}, which is the real database. Make a new Neon branch and use ITS connection string.`;
    }
  }

  // The live database is ALSO at exactly migrations 0000-0016, and in a CI job
  // there is no DATABASE_URL to compare with, so nothing else can tell a branch
  // copy from the real thing. A Neon host is therefore refused unless the live
  // host is named (only the host: it is not a secret) and is a different
  // endpoint. A local database needs no such check.
  if (!LOCAL_HOSTS.has(host)) {
    const named = env.REHEARSAL_PRODUCTION_HOST;
    if (!named || named.trim() === "") {
      return "Refusing to run: REHEARSAL_PRODUCTION_HOST is not set. Set it to the HOST of the live database (only the host, e.g. ep-...neon.tech, no user or password) so the rehearsal can refuse the live database.";
    }
    const liveHost = hostFromHostOnly(named);
    if (liveHost === null) {
      return "Refusing to run: REHEARSAL_PRODUCTION_HOST must be only the host of the live database (no user, password, scheme, path or query).";
    }
    if (endpointKey(liveHost) === key) {
      return "Refusing to run: the rehearsal host is the same endpoint as REHEARSAL_PRODUCTION_HOST, which is the live database. Make a new Neon branch and use ITS connection string.";
    }
  }
  return null;
}

/** `ep-cool-name-123456.eu-central-1.aws.neon.tech` -> `ep-cool…1.aws.neon.tech`: enough to compare with Neon's page, not enough to use. */
export function maskHost(host: string): string {
  if (host.length <= 18) return host;
  return `${host.slice(0, 7)}…${host.slice(-14)}`;
}

/** Remove every trace of the address, user name and password from `text`. */
export function scrub(text: string, rawUrl: string | undefined): string {
  if (!rawUrl) return text;
  let out = text.split(rawUrl).join("[rehearsal-url]");
  try {
    const u = new URL(rawUrl);
    for (const secret of [
      decodeURIComponent(u.password),
      u.password,
      decodeURIComponent(u.username),
      u.username,
      u.hostname,
    ]) {
      if (secret.length >= 3) out = out.split(secret).join("[hidden]");
    }
  } catch {
    // unreadable address: the raw replacement above is all there is
  }
  return out;
}

export interface JournalEntry {
  idx: number;
  tag: string;
  when: number;
}

export interface JournalPlan {
  /** Entries already recorded in the database, in order. */
  applied: number;
  /** The tags that the run will apply. */
  pending: string[];
}

/**
 * Compare the database's recorded migrations (their `created_at` stamps) with
 * the repository's journal. The rehearsal only runs on a database that is
 * exactly a prefix of the journal: anything else is a different history and
 * proves nothing.
 */
export function planJournal(
  repository: JournalEntry[],
  recorded: number[],
): { plan: JournalPlan } | { problem: string } {
  if (recorded.length === 0) {
    return {
      problem:
        "The database has no migrations recorded. A rehearsal needs a copy of the real database, not an empty one.",
    };
  }
  if (recorded.length > repository.length) {
    return {
      problem: `The database has ${recorded.length} migrations but this code knows ${repository.length}. It is not a copy the code can rehearse on.`,
    };
  }
  for (let i = 0; i < recorded.length; i++) {
    if (Number(recorded[i]) !== repository[i]!.when) {
      return {
        problem: `Migration ${i} in the database is not migration ${repository[i]!.tag} in the code. The history differs, so the rehearsal stops.`,
      };
    }
  }
  const pending = repository.slice(recorded.length).map((entry) => entry.tag);
  if (pending.length === 0) {
    return {
      problem:
        "Every migration is already applied on this branch. Make a fresh Neon branch of the real database and run again.",
    };
  }
  return { plan: { applied: recorded.length, pending } };
}
