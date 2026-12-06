import { and, eq, like, lt, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import { rateLimitBuckets } from "@/server/db/schema";
import { rateLimited } from "@/server/errors";

export interface RateLimit {
  /** Most attempts allowed in one window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** What the caller is told when refused. English; see the API's codes. */
  message: string;
}

/**
 * Sign-in attempts per email AND client address together. Reset on a
 * successful sign-in.
 *
 * Keyed on the pair so that someone who only knows an email address cannot
 * lock its owner out: their attempts fill their own bucket, not the owner's.
 */
export const SIGN_IN_LIMIT: RateLimit = {
  limit: 8,
  windowMs: 10 * 60 * 1000,
  message: "Too many sign-in attempts. Try again later.",
};

/**
 * New accounts per client address. Generous: a family, a school office or a
 * university network can share one address, and a legitimate burst is a
 * handful of accounts, not dozens.
 */
export const REGISTRATION_LIMIT: RateLimit = {
  limit: 10,
  windowMs: 60 * 60 * 1000,
  message: "Too many new accounts from this network. Try again later.",
};

/**
 * Password reset requests (D-0073). Per address AND per email, both counted on
 * every request whether or not the account exists, so the answer and the
 * limit say nothing about which addresses are registered. The per-email limit
 * stops someone filling a stranger's inbox; it cannot lock anyone out, because
 * a reset already sent stays valid.
 */
export const PASSWORD_RESET_ADDRESS_LIMIT: RateLimit = {
  limit: 10,
  windowMs: 60 * 60 * 1000,
  message: "Too many reset requests from this network. Try again later.",
};

export const PASSWORD_RESET_EMAIL_LIMIT: RateLimit = {
  limit: 3,
  windowMs: 60 * 60 * 1000,
  message: "Too many reset requests. Try again later.",
};

/** Attempts to use a link token, per address: guessing one is hopeless, but no reason to let anyone try fast. */
export const EMAIL_TOKEN_ADDRESS_LIMIT: RateLimit = {
  limit: 20,
  windowMs: 15 * 60 * 1000,
  message: "Too many attempts. Try again later.",
};

/** Verification emails a signed-in person may ask for again. */
export const VERIFICATION_RESEND_LIMIT: RateLimit = {
  limit: 3,
  windowMs: 60 * 60 * 1000,
  message: "Too many verification emails. Try again later.",
};

/** Messages per sender, across all their threads. */
export const MESSAGE_LIMIT: RateLimit = {
  limit: 30,
  windowMs: 10 * 60 * 1000,
  message: "Too many messages in a short time. Wait a few minutes.",
};

/*
 * Administrator sign-in (D-0052). Counted on FAILURES, per email AND address
 * together (so a stranger cannot lock the real administrator out by guessing
 * from their own address), with higher ceilings per address and per email that
 * stop a wide guesser. Only the ceilings can refuse the right password, and the
 * email ceiling does not (the password is still checked; see AdminAuthService).
 */
export const ADMIN_PASSWORD_PAIR_LIMIT: RateLimit = {
  limit: 5,
  windowMs: 15 * 60 * 1000,
  message: "Too many sign-in attempts. Try again later.",
};

export const ADMIN_PASSWORD_ADDRESS_LIMIT: RateLimit = {
  limit: 20,
  windowMs: 60 * 60 * 1000,
  message: "Too many sign-in attempts. Try again later.",
};

/**
 * Right passwords per account AND address: each one mints a challenge and an
 * audit row, so a password-holder is bounded from any one address.
 */
export const ADMIN_PASSWORD_SUCCESS_LIMIT: RateLimit = {
  limit: 20,
  windowMs: 60 * 60 * 1000,
  message: "Too many sign-in attempts. Try again later.",
};

/*
 * The email-wide ceiling below NEVER refuses a right password, so it is not a
 * guessing defence and must not be mistaken for one: it only turns away a wrong
 * password once a wide guesser has used up the hour. The real defences are the
 * per-email-and-address limit above, the cost of every scrypt check, and the
 * second factor (D-0052).
 */
export const ADMIN_PASSWORD_EMAIL_CEILING: RateLimit = {
  limit: 30,
  windowMs: 60 * 60 * 1000,
  message: "Too many sign-in attempts. Try again later.",
};

/** Wrong second-step codes per account AND address, counted on failures. */
export const ADMIN_SECOND_STEP_LIMIT: RateLimit = {
  limit: 5,
  windowMs: 10 * 60 * 1000,
  message: "Too many attempts. Try again later.",
};

/**
 * Wrong authenticator codes per ACCOUNT, across every address, per day. This is
 * the real defence against a password-holder guessing codes from many
 * addresses (the per-address and per-challenge limits only slow one of them).
 * Past it the authenticator path is refused for the account, even a correct
 * code, until the window ends; a one-time recovery code (high entropy) and
 * `pnpm admin:reset-2fa` still work, so the owner is never locked out. Twenty a
 * day keeps a sustained guesser under about 2% a year of landing one of the
 * three codes valid at any moment. A stranger without the password cannot
 * spend it: the code step needs a live challenge. Fixed window, so a burst at a
 * boundary can use up to twice the limit.
 */
export const ADMIN_TOTP_ACCOUNT_CAP: RateLimit = {
  limit: 20,
  windowMs: 24 * 60 * 60 * 1000,
  message: "Too many wrong codes on this account.",
};

/** The first-administrator bootstrap: per address, and across everyone. */
export const ADMIN_BOOTSTRAP_ADDRESS_LIMIT: RateLimit = {
  limit: 5,
  windowMs: 60 * 60 * 1000,
  message: "Too many attempts. Try again later.",
};
/** Counts only attempts that had the right setup token, so a stranger cannot spend it. */
export const ADMIN_BOOTSTRAP_GLOBAL_LIMIT: RateLimit = {
  limit: 20,
  windowMs: 60 * 60 * 1000,
  message: "Too many attempts. Try again later.",
};

/**
 * Count one attempt against `key`, and refuse it if the window is full.
 *
 * One statement, so it is atomic across every instance of the app: the
 * upsert either creates the row, restarts an expired window, or increments
 * the current one, and hands back the new count. Two requests arriving
 * together cannot both read "7" and both be allowed an eighth attempt, which
 * is what a read-then-write would allow.
 *
 * Fixed window, not sliding: simpler, and for these limits the burst at a
 * window boundary (at most twice the limit) does not matter.
 */
export async function consumeAttempt(
  key: string,
  { limit, windowMs, message }: RateLimit,
): Promise<void> {
  const window = sql`make_interval(secs => ${windowMs / 1000})`;

  const [row] = await db()
    .insert(rateLimitBuckets)
    .values({
      key,
      count: 1,
      resetAt: sql`now() + ${window}`,
    })
    .onConflictDoUpdate({
      target: rateLimitBuckets.key,
      set: {
        count: sql`case when ${rateLimitBuckets.resetAt} <= now() then 1 else ${rateLimitBuckets.count} + 1 end`,
        resetAt: sql`case when ${rateLimitBuckets.resetAt} <= now() then now() + ${window} else ${rateLimitBuckets.resetAt} end`,
      },
    })
    .returning({ count: rateLimitBuckets.count });

  // About one call in a hundred sweeps rows expired for a day or more, so the
  // table stays small without a scheduled job. Not awaited: a slow sweep must
  // not hold up the request it happened to land on, and a failed one is
  // harmless.
  if (Math.random() < 0.01) {
    void db()
      .delete(rateLimitBuckets)
      .where(lt(rateLimitBuckets.resetAt, sql`now() - interval '1 day'`))
      .catch(() => undefined);
  }

  if (row.count > limit) throw rateLimited(message);
}

/** Forget the attempts against `key`, e.g. after a successful sign-in. */
export async function clearAttempts(key: string): Promise<void> {
  await db().delete(rateLimitBuckets).where(eq(rateLimitBuckets.key, key));
}

/** Test-only: forget every key that starts with `prefix`. */
export async function clearAttemptsWithPrefix(prefix: string): Promise<void> {
  // Escaped, so a prefix containing % or _ matches only itself.
  const escaped = prefix.replace(/[\\%_]/g, (c) => `\\${c}`);
  await db()
    .delete(rateLimitBuckets)
    .where(like(rateLimitBuckets.key, `${escaped}%`));
}

/**
 * Take back one counted attempt (the attempt turned out to be right). The row
 * goes when it reaches zero, because a count of zero is not allowed.
 */
export async function releaseAttempt(key: string): Promise<void> {
  await db()
    .delete(rateLimitBuckets)
    .where(
      and(eq(rateLimitBuckets.key, key), sql`${rateLimitBuckets.count} <= 1`),
    );
  await db()
    .update(rateLimitBuckets)
    .set({ count: sql`${rateLimitBuckets.count} - 1` })
    .where(
      and(eq(rateLimitBuckets.key, key), sql`${rateLimitBuckets.count} > 1`),
    );
}
