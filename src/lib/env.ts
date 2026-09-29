import { z } from "zod";

/**
 * Environment handling.
 *
 * Two hard rules:
 *  1. Server secrets are read lazily via `serverEnv()` so that `next build`
 *     never requires production credentials to be present.
 *  2. Anything the browser may read must be prefixed `NEXT_PUBLIC_` and must
 *     never contain a secret. Never add a secret to `publicEnvSchema`.
 */

/**
 * Hosts that can never be a real database: the names reserved for
 * documentation and testing (RFC 2606). A connection string with one of
 * them was copied from an example and never filled in, which is exactly what
 * a first Vercel deploy had. Refusing it here names the problem; letting it
 * through fails every page with a DNS error instead.
 */
export function isPlaceholderHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return (
    /(^|\.)example\.(com|net|org)$/.test(host) ||
    /\.(example|invalid|test)$/.test(host) ||
    ["example", "invalid", "test"].includes(host)
  );
}

const databaseUrlSchema = z
  .url({ protocol: /^postgres(ql)?$/ })
  .refine((value) => !isPlaceholderHost(new URL(value).hostname), {
    message: "is a placeholder example, not a real database",
  });

const blankToUndefined = (value: string | undefined) =>
  value && value.trim() !== "" ? value : undefined;

/**
 * Which variables hold the database connection.
 *
 * `DATABASE_URL` is this project's name. Hosting integrations use others:
 * Vercel's Postgres and Supabase integrations set `POSTGRES_URL`; Neon's
 * sets `DATABASE_URL` and a direct `DATABASE_URL_UNPOOLED`. Accepting those
 * names means connecting a database in the Vercel dashboard is enough.
 */
function databaseVariables(env: NodeJS.ProcessEnv) {
  const url =
    blankToUndefined(env.DATABASE_URL) ?? blankToUndefined(env.POSTGRES_URL);
  return {
    DATABASE_URL: url,
    DATABASE_MIGRATION_URL:
      blankToUndefined(env.DATABASE_URL_UNPOOLED) ??
      blankToUndefined(env.POSTGRES_URL_NON_POOLING) ??
      url,
  };
}

const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  /**
   * Postgres connection string. Never logged, never sent to the client.
   * Read from `DATABASE_URL`, or `POSTGRES_URL` when that is absent (see
   * `databaseVariables`). A placeholder host is refused by name.
   */
  DATABASE_URL: databaseUrlSchema,

  /**
   * The connection migrations run over: a direct (unpooled) one when the
   * host provides it, otherwise `DATABASE_URL`. Migrations take locks and
   * run DDL, which a transaction-mode pooler handles badly.
   */
  DATABASE_MIGRATION_URL: databaseUrlSchema,

  /** Max Postgres connections held by this process. */
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),

  /** Enables verbose SQL logging. Must stay off in production. */
  DATABASE_LOG_QUERIES: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

/**
 * Falls back to the origin Vercel assigns automatically when nobody has set
 * a real one yet. `VERCEL_URL` is a system variable Vercel always provides
 * at build and runtime — no dashboard configuration needed.
 */
function defaultAppUrl(): string {
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

const publicEnvSchema = z.object({
  /**
   * Absolute origin of the web app, used to build links. Not a secret.
   * An unset OR blank value both fall through to `defaultAppUrl()` — a
   * dashboard variable added with an empty value is common enough (and
   * indistinguishable from "unset" to whoever configured it) that treating
   * only `undefined` as missing, as `.default()` does on its own, silently
   * failed a real deploy: an empty string reached `z.url()` directly and
   * threw before the default ever had a chance to apply.
   */
  NEXT_PUBLIC_APP_URL: z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.url().default(defaultAppUrl),
  ),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type PublicEnv = z.infer<typeof publicEnvSchema>;

let cachedServerEnv: ServerEnv | undefined;

/**
 * Validated server environment. Throws a redacted error listing only the
 * offending variable *names* — never their values.
 */
export function serverEnv(): ServerEnv {
  if (cachedServerEnv) return cachedServerEnv;

  const parsed = serverEnvSchema.safeParse({
    ...process.env,
    ...databaseVariables(process.env),
  });
  if (!parsed.success) {
    // Names and zod's reason only. Neither contains the value itself.
    // DATABASE_MIGRATION_URL is derived, usually from DATABASE_URL itself:
    // when both fail, report the one a person actually sets.
    const issues = parsed.error.issues;
    const urlFailed = issues.some((i) => i.path[0] === "DATABASE_URL");
    const names = issues
      .filter((i) => !(urlFailed && i.path[0] === "DATABASE_MIGRATION_URL"))
      .map((issue) => `${issue.path.join(".")} (${issue.message})`)
      .join(", ");
    throw new Error(
      `Invalid or missing environment variables: ${names}. ` +
        `See .env.example and docs/ARCHITECTURE.md.`,
    );
  }

  cachedServerEnv = parsed.data;
  return cachedServerEnv;
}

/** Test-only hook so suites can swap env without leaking state between files. */
export function resetServerEnvCache(): void {
  cachedServerEnv = undefined;
}

/**
 * Which Vercel environment this process is running in ("production",
 * "preview", "development"), or undefined outside Vercel. The build step
 * that migrates the database acts only in production.
 */
export function vercelEnvironment(): string | undefined {
  return blankToUndefined(process.env.VERCEL_ENV);
}

export const publicEnv: PublicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
});
