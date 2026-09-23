import { config as loadEnv } from "dotenv";
import { defineConfig } from "drizzle-kit";

/*
 * Match Next.js's precedence so one file configures both: `.env.local` wins,
 * `.env` is the fallback. In CI neither exists and the values come from the
 * environment directly.
 */
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ path: ".env", quiet: true });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.",
  );
}

export default defineConfig({
  schema: "./src/server/db/schema/index.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: databaseUrl },
  // Generated SQL is committed and reviewed; never auto-push to a real database.
  strict: true,
  verbose: true,
});
