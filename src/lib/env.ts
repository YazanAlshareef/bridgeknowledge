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

const databaseUrlSchema = z.url({ protocol: /^postgres(ql)?$/ }).refine(
  (value) => {
    // zod runs this even when the URL check above failed; that failure is
    // already reported, so an unparseable value passes here.
    try {
      return !isPlaceholderHost(new URL(value).hostname);
    } catch {
      return true;
    }
  },
  { message: "is a placeholder example, not a real database" },
);

const blankToUndefined = (value: string | undefined) =>
  value && value.trim() !== "" ? value : undefined;

/**
 * Which variables hold the database connection, as two families.
 *
 * `DATABASE_URL` is this project's name, and Neon's integration sets it
 * with a direct `DATABASE_URL_UNPOOLED` beside it. Vercel's Postgres and
 * Supabase integrations set `POSTGRES_URL` with `POSTGRES_URL_NON_POOLING`.
 * Accepting both means connecting a database in the Vercel dashboard is
 * enough. The direct URL always comes from the SAME family as the one the
 * site uses: a leftover from another integration must never send
 * migrations to a different database (found in review).
 */
function databaseVariables(env: NodeJS.ProcessEnv): {
  url: string | undefined;
  direct: { name: string; value: string } | undefined;
} {
  const own = blankToUndefined(env.DATABASE_URL);
  if (own) {
    const direct = blankToUndefined(env.DATABASE_URL_UNPOOLED);
    return {
      url: own,
      direct: direct
        ? { name: "DATABASE_URL_UNPOOLED", value: direct }
        : undefined,
    };
  }
  const vercel = blankToUndefined(env.POSTGRES_URL);
  const direct = vercel
    ? blankToUndefined(env.POSTGRES_URL_NON_POOLING)
    : undefined;
  return {
    url: vercel,
    direct: direct
      ? { name: "POSTGRES_URL_NON_POOLING", value: direct }
      : undefined,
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

  /** Max Postgres connections held by this process. */
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),

  /**
   * Google Gemini API key for the AI agents' model provider (D-0037). Optional:
   * without it no model is connected and the agents say so. A secret. Never
   * logged, never sent to the client, never put in a NEXT_PUBLIC_ variable.
   */
  GEMINI_API_KEY: z.preprocess(
    (value) => (typeof value === "string" ? blankToUndefined(value) : value),
    z.string().min(10).optional(),
  ),

  /** Which Gemini model to call. Set it deliberately; there is no verified default. */
  GEMINI_MODEL: z.preprocess(
    (value) => (typeof value === "string" ? blankToUndefined(value) : value),
    z
      .string()
      .regex(/^[a-z0-9][a-z0-9.\-]{1,63}$/)
      .optional(),
  ),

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
    DATABASE_URL: databaseVariables(process.env).url,
  });
  if (!parsed.success) {
    // Names and zod's reason only. Neither contains the value itself.
    const names = parsed.error.issues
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
 * The connection migrations run over: the direct (unpooled) URL of the same
 * provider as `DATABASE_URL` when there is one, otherwise `DATABASE_URL`
 * itself. Migrations take locks and run DDL, which a transaction-mode pooler
 * handles badly.
 *
 * Separate from `serverEnv()` on purpose: only the build step migrates, so a
 * mistyped direct URL fails that step and never the running site (found in
 * review). Throws naming the variable, never its value.
 */
export function migrationDatabaseUrl(): string {
  const { DATABASE_URL } = serverEnv();
  const { direct } = databaseVariables(process.env);
  if (!direct) return DATABASE_URL;
  const parsed = databaseUrlSchema.safeParse(direct.value);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment variable: ${direct.name} (${parsed.error.issues[0]?.message}).`,
    );
  }
  return parsed.data;
}

/**
 * Which Vercel environment this process is running in ("production",
 * "preview", "development"), or undefined outside Vercel. The build step
 * that migrates the database acts only in production.
 */
export function vercelEnvironment(): string | undefined {
  return blankToUndefined(process.env.VERCEL_ENV);
}

/**
 * The secret that keys the security log's digests (`SECURITY_LOG_KEY`), or
 * undefined when none is set. Separate from `serverEnv()` because a log line
 * must never fail for want of database credentials. When it is not set the log
 * uses a random key made per process, which is safe by default: digests then
 * match only within one running instance. Set it to correlate across instances.
 */
export function securityLogKey(): string | undefined {
  const value = blankToUndefined(process.env.SECURITY_LOG_KEY);
  return value && value.length >= 16 ? value : undefined;
}

/**
 * Whether this is `next dev`. Separate from `serverEnv()` because the proxy
 * runs on every request and must not need database credentials to decide it.
 */
export function isDevelopment(): boolean {
  return process.env.NODE_ENV === "development";
}

/**
 * Whether search engines may index this site. The site is PRIVATE until launch:
 * only the exact value `on` opens it, so an unset, blank or mistyped variable
 * (`ON`, `true`, `1`) keeps it closed. Read by `robots.ts`; `next.config.ts`
 * applies the same rule to the `X-Robots-Tag` header (a unit test keeps the two
 * in step). Flip it on in Production only once the launch gate is cleared.
 */
export function indexingAllowed(
  value: string | undefined = process.env.SITE_INDEXING,
): boolean {
  return value === "on";
}

export const publicEnv: PublicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
});
