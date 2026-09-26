import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { serverEnv } from "@/lib/env";

/**
 * Session tokens.
 *
 * The token in the cookie is a bearer credential: whoever holds it is the
 * user, for as long as it lives. So the database stores only its SHA-256
 * hash, exactly as it stores only a hash of a password. A dump of `sessions`
 * then lets nobody sign in as anybody.
 *
 * SHA-256 rather than scrypt here, deliberately. A password is low-entropy
 * and human-chosen, so it needs a slow KDF to survive a guessing attack. A
 * 256-bit random token cannot be guessed at all, and the hash is computed on
 * every authenticated request — a deliberately slow one would be a
 * self-inflicted denial of service.
 */

/** 256 bits. Guessing one is not a threat model, it is a fantasy. */
const TOKEN_BYTES = 32;

/** The cookie name. `__Host-` prefix would require HTTPS, which local dev is not. */
export const SESSION_COOKIE = "bk_session";

/** Thirty days. Long enough not to nag, short enough to bound a theft. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Rotate a session's expiry only after this much of its life has passed, so a
 * busy user does not generate a database write on every single request.
 */
export const SESSION_REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;

export function createSessionToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Compare two token hashes without leaking, through timing, how much of a
 * guess was right.
 *
 * Lookups below go through a unique index rather than a scan, so this is
 * belt-and-braces — but the cost is a few microseconds and the failure mode
 * it prevents is silent.
 */
export function sessionHashesMatch(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Cookie attributes.
 *
 * - `httpOnly` — script cannot read it, so an XSS bug cannot simply exfiltrate
 *   the session.
 * - `sameSite: lax` — not sent on cross-site POSTs, which is the CSRF defence
 *   for every state-changing route here. `strict` would break following a
 *   link back into the site while signed in.
 * - `secure` in production only, because local development is plain HTTP and
 *   a cookie that never sets is a login that silently never works.
 */
export function sessionCookieOptions(maxAgeMs: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    // Read through `serverEnv()`: `process.env` is confined to src/lib/env.ts
    // by an ESLint rule, so every variable is declared and validated once.
    secure: serverEnv().NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(maxAgeMs / 1000),
  };
}
