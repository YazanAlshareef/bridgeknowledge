import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { serverEnv } from "@/lib/env";
import * as schema from "./schema";

export type Database = ReturnType<typeof createDatabase>;

function createDatabase() {
  const env = serverEnv();

  const client = postgres(env.DATABASE_URL, {
    max: env.DATABASE_POOL_MAX,
    // Postgres notices are noisy and can echo statement text; keep them off.
    onnotice: () => {},
  });

  return drizzle(client, {
    schema,
    logger: env.DATABASE_LOG_QUERIES,
  });
}

/**
 * Lazily created singleton.
 *
 * Next.js reloads modules in development, so the connection is cached on
 * `globalThis` to avoid exhausting Postgres with a new pool per reload.
 */
const globalForDb = globalThis as unknown as {
  __bridgeknowledgeDb?: Database;
};

export function db(): Database {
  globalForDb.__bridgeknowledgeDb ??= createDatabase();
  return globalForDb.__bridgeknowledgeDb;
}
