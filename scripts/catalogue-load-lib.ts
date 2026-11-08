/**
 * Small pure helpers the Vercel deploy load shares (D-0067): scrubbing secrets
 * out of a log line, and which required migrations a database lacks. No I/O
 * and no `process` access. Nothing here returns a connection string, a host, a
 * user or a password.
 */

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
  "0026_catalogue_loads",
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
