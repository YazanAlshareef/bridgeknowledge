import { fileURLToPath } from "node:url";

import { config as loadEnv } from "dotenv";
import { defineConfig } from "vitest/config";

/*
 * Match Next.js and drizzle.config.ts precedence so one file configures
 * everything locally. In CI neither file exists and DATABASE_URL comes from
 * the environment directly; `dotenv` is a no-op in that case.
 */
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ path: ".env", quiet: true });

/**
 * Integration suite. Requires a real Postgres reachable at DATABASE_URL.
 * Kept separate from the unit config so `pnpm test` stays fast and dependency
 * free, and so a missing database fails loudly instead of silently skipping.
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    // `{ts,tsx}` for the same reason as the unit config: a pattern that
    // quietly skips a file produces a green run that proves nothing.
    include: ["tests/integration/**/*.test.{ts,tsx}"],
    // The agents are OFF unless this is set (D-0059). Most of this suite tests
    // what an agent does once it is on; the file that tests "off" removes it.
    env: { AI_AGENTS_ENABLED: "true" },
    // These share one database; running files in parallel would cross-talk.
    fileParallelism: false,
    hookTimeout: 30_000,
  },
});
