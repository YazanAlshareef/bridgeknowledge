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

const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  /** Postgres connection string. Never logged, never sent to the client. */
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),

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

  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues
      .map((issue) => issue.path.join("."))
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

export const publicEnv: PublicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
});
