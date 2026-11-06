/**
 * Picks the one database a catalogue-load step may touch, from the two
 * explicit secrets and the mode (never from a YAML expression), and removes the
 * other secret from the process so nothing downstream can see it.
 *
 * Messages name the secret, never a value.
 */
import { selectDatabaseUrl } from "./catalogue-load-lib";

/** Postgres refuses every write on a session that starts with this. */
const READ_ONLY_OPTION = "default_transaction_read_only=on";

/**
 * Sets `DATABASE_URL` for this process. `CATALOGUE_TARGET` (a mode name) wins
 * over `LOAD_MODE`, so a step can read the backup while the run is a production
 * run. With `readOnly`, the connection itself starts read-only (a second lock
 * beside the read-only transaction the post-check opens).
 */
export function selectTargetDatabase(
  env: NodeJS.ProcessEnv,
  options: { readOnly?: boolean } = {},
): string {
  const mode = env.CATALOGUE_TARGET || env.LOAD_MODE || "";
  const chosen = selectDatabaseUrl(mode, {
    backup: env.CATALOGUE_BACKUP_DATABASE_URL,
    production: env.CATALOGUE_PRODUCTION_DATABASE_URL,
  });
  if ("problem" in chosen) throw new Error(chosen.problem);
  let url = chosen.url;
  if (options.readOnly) {
    url += `${url.includes("?") ? "&" : "?"}${READ_ONLY_OPTION}`;
  }
  env.DATABASE_URL = url;
  delete env.CATALOGUE_BACKUP_DATABASE_URL;
  delete env.CATALOGUE_PRODUCTION_DATABASE_URL;
  return mode;
}
