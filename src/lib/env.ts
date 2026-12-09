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

  /**
   * Whether the agents that run inside the web app (the Sales Advisor, Support,
   * Admissions, Visa, Complaints, Marketing and the background worker's agent
   * jobs) may start work and mark themselves connected (D-0059). OFF unless
   * this is exactly `true`: a public request alone never switches an agent on.
   * Anything else (`TRUE`, `1`, `yes`, blank) is off. It never throws: a
   * mistyped value must not take the whole site down (review finding M1).
   */
  AI_AGENTS_ENABLED: z.preprocess((value) => value === "true", z.boolean()),

  /**
   * Most Gemini tokens (input + output) all agents may use in a UTC day. Unset
   * or blank means the built-in default of 50,000 (D-0059), applied whenever a
   * key and model exist; a valid value here (a whole number from 1,000 to
   * 1,000,000,000) replaces it. An invalid one (`0`, `abc`, `-5`) is treated as
   * unset, so the conservative default applies and the site does not crash
   * (review finding M1). When reached, model calls are refused for the rest of
   * the day and agents fall back to plain wording.
   */
  GEMINI_DAILY_TOKEN_LIMIT: z.preprocess(
    (value) => parseDailyTokenLimit(value).limit,
    z.number().optional(),
  ),

  /**
   * List prices in US dollars per million tokens, from Google's current pricing
   * page. Optional: with both set a cost estimate is stored; without them cost
   * is reported as "not estimated", never guessed.
   */
  GEMINI_INPUT_USD_PER_MTOK: z.preprocess(
    (value) => (typeof value === "string" ? blankToUndefined(value) : value),
    z.coerce.number().min(0).max(1000).optional(),
  ),
  GEMINI_OUTPUT_USD_PER_MTOK: z.preprocess(
    (value) => (typeof value === "string" ? blankToUndefined(value) : value),
    z.coerce.number().min(0).max(1000).optional(),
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
function parseDailyTokenLimit(value: unknown): {
  limit: number | undefined;
  invalid: boolean;
} {
  const text = typeof value === "string" ? blankToUndefined(value) : value;
  if (text === undefined || text === null)
    return { limit: undefined, invalid: false };
  const parsed = z.coerce
    .number()
    .int()
    .min(1000)
    .max(1_000_000_000)
    .safeParse(text);
  return parsed.success
    ? { limit: parsed.data, invalid: false }
    : { limit: undefined, invalid: true };
}

/** True when GEMINI_DAILY_TOKEN_LIMIT is set to something unusable (it is then ignored). */
export function dailyTokenLimitIsInvalid(
  value: string | undefined = process.env.GEMINI_DAILY_TOKEN_LIMIT,
): boolean {
  return parseDailyTokenLimit(value).invalid;
}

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
 * The shared secret that lets a scheduler call the worker tick
 * (`CRON_SECRET`), or undefined when none is set or it is too short to be a
 * secret. Separate from `serverEnv()` so the tick route can answer "not
 * configured" without database credentials. Vercel Cron sends it as a Bearer
 * token; the GitHub Actions scheduler sends the same value.
 */
export function workerSecret(): string | undefined {
  const value = blankToUndefined(process.env.CRON_SECRET);
  return value && value.length >= 32 ? value : undefined;
}

/**
 * Where server errors are reported (D-0072). Off unless `SENTRY_DSN` is set to
 * an https URL: without it nothing leaves the server and errors only reach the
 * host's logs, as before. The DSN is not a secret in Sentry's model (it can
 * only send events), but it is kept server-side anyway: only the server
 * reports. `environment` and `release` label each report so a fault can be
 * tied to a deploy; both come from variables Vercel sets on its own.
 */
export interface ErrorReportingConfig {
  dsn: string;
  environment: string;
  release: string | undefined;
}

export function errorReportingConfig(
  env: Record<string, string | undefined> = process.env,
): ErrorReportingConfig | undefined {
  const dsn = blankToUndefined(env.SENTRY_DSN)?.trim();
  if (!dsn || !dsn.startsWith("https://")) return undefined;
  return {
    dsn,
    environment:
      blankToUndefined(env.VERCEL_ENV) ??
      blankToUndefined(env.NODE_ENV) ??
      "development",
    release: blankToUndefined(env.VERCEL_GIT_COMMIT_SHA),
  };
}

/**
 * The key that encrypts administrators' authenticator secrets and keys their
 * recovery-code hashes (`ADMIN_2FA_KEY`): 32 random bytes, base64. Undefined
 * when it is missing, malformed OR obviously not random, and administrator sign-in then FAILS CLOSED
 * (D-0052): it never falls back to a password alone. Read on every call, not
 * cached, so a fixed deploy takes effect and tests can swap it.
 */
export function adminTwoFactorKey(): Buffer | undefined {
  const value = blankToUndefined(process.env.ADMIN_2FA_KEY)?.trim();
  if (!value || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(value)) return undefined;
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) return undefined;
  // Not random: all one byte, or a short pattern repeated. A real key from a
  // random source has about 28 distinct byte values in 32; under 16 is not one.
  if (new Set(key).size < 16) return undefined;
  return key;
}

/**
 * The one-time token that lets the first administrator be created from the
 * site (`ADMIN_BOOTSTRAP_TOKEN`, at least 32 characters, not obviously patterned,
 * surrounding whitespace ignored). Undefined when unset
 * or too short, and the bootstrap page then does not exist. It is worthless
 * once any administrator exists; remove it afterwards.
 */
export function adminBootstrapToken(): string | undefined {
  // Trimmed: a pasted trailing newline or space must not silently break it.
  const value = blankToUndefined(process.env.ADMIN_BOOTSTRAP_TOKEN)?.trim();
  if (!value || value.length < 32) return undefined;
  // Not random: one character repeated, or a short pattern. A real token of
  // this length has well over 8 distinct characters.
  if (new Set(value).size < 8) return undefined;
  return value;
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

/**
 * What the production access gate does (D-0053).
 *
 * The site is closed to everyone but the owner until launch. A hidden site
 * (`SITE_INDEXING`) is only hidden from search; this is the lock.
 *
 * - `off`: no gate. Local development, tests, previews, and a deliberate
 *   `SITE_ACCESS_GATE=off` (the exact value) at launch. The end-to-end server
 *   (`next start`, so NODE_ENV=production) opts out the same way.
 * - `code`: HTTP Basic auth; the password is `SITE_ACCESS_CODE`, any username.
 *   A code of at least 16 characters turns the gate on in ANY environment, so a
 *   preview can be locked too.
 * - `closed`: the gate is required (production, see `isProductionEnvironment`) but no usable code is set.
 *   Every request is refused with 503. It never falls open for want of a variable.
 *
 * Read on every call, not cached, so the proxy sees the live environment.
 */
export type AccessGate =
  { mode: "off" } | { mode: "closed" } | { mode: "code"; code: string };

const MIN_ACCESS_CODE_LENGTH = 16;

export function siteAccessGate(
  env: Record<string, string | undefined> = process.env,
): AccessGate {
  if (env.SITE_ACCESS_GATE === "off") return { mode: "off" };
  const code = blankToUndefined(env.SITE_ACCESS_CODE)?.trim();
  const required = isProductionEnvironment(env) || code !== undefined;
  if (!required) return { mode: "off" };
  if (code && code.length >= MIN_ACCESS_CODE_LENGTH) {
    return { mode: "code", code };
  }
  return { mode: "closed" };
}

/**
 * The address the admin area lives at, apart from the public site (D-0075).
 *
 * `ADMIN_HOST` is a bare host name such as `admin.example.com` or
 * `bridgeknowledge-admin.vercel.app`; a pasted `https://` and a trailing slash
 * or path are tolerated. Several hosts may be given, comma-separated, so a
 * custom domain and its vercel.app alias can both serve the admin area.
 *
 * Unset or blank: no separation. Every host serves everything, as before, which
 * is what local development, tests and preview deployments want.
 *
 * Read on every call, not cached, so the proxy sees the live environment.
 */
export function adminHosts(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const raw = blankToUndefined(env.ADMIN_HOST);
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) =>
      entry
        .trim()
        .toLowerCase()
        .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
        .replace(/[/?#].*$/, "")
        .replace(/:\d+$/, "")
        .replace(/\.$/, ""),
    )
    .filter((host) => host.length > 0);
}

/**
 * Whether the demo catalogue (the invented schools) may be loaded here (D-0054).
 * Never in production: Vercel production, or any process whose NODE_ENV is
 * `production` when Vercel does not say it is a preview. Connecting a production
 * database must not put 20 invented schools in front of families.
 */
export function demoCatalogueAllowed(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return !isProductionEnvironment(env);
}

/**
 * Whether this process is production (D-0053, D-0054). Vercel's own variable
 * decides when it is there (`production`, or `preview`/`development`, even
 * though a preview build also runs with NODE_ENV=production). When it is
 * missing (the project's system variables are switched off, or this is not
 * Vercel at all), a process with NODE_ENV=production counts as production, so
 * an absent variable closes the site instead of opening it.
 */
export function isProductionEnvironment(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const vercel = blankToUndefined(env.VERCEL_ENV);
  if (vercel) return vercel === "production";
  return env.NODE_ENV === "production";
}

export const publicEnv: PublicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
});

/**
 * How transactional email leaves this process (D-0073).
 *
 * - `resend`: `RESEND_API_KEY` (starts `re_`) and `EMAIL_FROM` (an address, or
 *   `Name <address>`) are both set. Mail is sent through Resend's HTTP API.
 * - `log`: neither is set and this is not production. Development prints the
 *   message (with its link) to the server console so the flows can be tried
 *   without a provider; tests capture it in memory.
 * - `disabled`: production without both variables, or a key without a sender.
 *   Nothing is sent and nothing is printed: a reset link in a production log is
 *   a credential in a log. The flows still answer, so the site does not break.
 *
 * Separate from `serverEnv()` so a missing or mistyped mail setting can never
 * take the site down. Read on every call so tests can swap it.
 */
export type EmailSettings =
  | { mode: "resend"; apiKey: string; from: string; replyTo?: string }
  | { mode: "log" }
  | { mode: "disabled"; reason: "not_configured" | "invalid" };

const EMAIL_FROM_PATTERN =
  /^(?:[^<>\r\n]{1,100} <[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)$/;

export function emailSettings(
  env: Record<string, string | undefined> = process.env,
): EmailSettings {
  const apiKey = blankToUndefined(env.RESEND_API_KEY)?.trim();
  const from = blankToUndefined(env.EMAIL_FROM)?.trim();
  const replyTo = blankToUndefined(env.EMAIL_REPLY_TO)?.trim();

  if (!apiKey && !from) {
    return isProductionEnvironment(env)
      ? { mode: "disabled", reason: "not_configured" }
      : { mode: "log" };
  }
  if (
    !apiKey ||
    !/^re_[A-Za-z0-9_]{8,}$/.test(apiKey) ||
    !from ||
    !EMAIL_FROM_PATTERN.test(from) ||
    (replyTo !== undefined && !EMAIL_FROM_PATTERN.test(replyTo))
  ) {
    return { mode: "disabled", reason: "invalid" };
  }
  return { mode: "resend", apiKey, from, ...(replyTo ? { replyTo } : {}) };
}
