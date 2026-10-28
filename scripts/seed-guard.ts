/**
 * Stops `pnpm db:seed` from loading the invented demo schools into a database
 * that is not local (D-0054).
 *
 * The environment check in `demoCatalogueAllowed()` cannot see which database
 * a laptop is aimed at: a `.env.local` that points at a real database has no
 * VERCEL_ENV and no NODE_ENV=production. The address can be seen. Local means
 * the loopback names and the plain service names CI and docker compose use;
 * anything else needs `ALLOW_REMOTE_DEMO_SEED=1` said out loud.
 */
const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
  "postgres",
  "db",
]);

/** Why seeding `databaseUrl` is refused, or null when it may go ahead. Never prints a password. */
export function remoteSeedProblem(
  databaseUrl: string,
  env: Record<string, string | undefined>,
): string | null {
  let host: string;
  try {
    host = new URL(databaseUrl).hostname;
  } catch {
    return "Refusing to seed: the database address cannot read as a URL.";
  }
  if (LOCAL_HOSTS.has(host.toLowerCase())) return null;
  if (env.ALLOW_REMOTE_DEMO_SEED === "1") return null;
  return (
    `Refusing to load the invented demo schools into ${host}: that is not a local database. ` +
    "If this really is a throwaway preview database, run again with ALLOW_REMOTE_DEMO_SEED=1."
  );
}
