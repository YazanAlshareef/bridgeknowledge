import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from "node:crypto";
import { promisify } from "node:util";

/*
 * `promisify` cannot see through scrypt's overloads and resolves to the
 * three-argument form, which drops the options we need to set the cost. The
 * cast names the overload we are actually calling.
 */
const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>;

/**
 * Password hashing with scrypt from Node's standard library.
 *
 * scrypt is deliberately memory-hard: an attacker with a GPU farm cannot
 * parallelise it nearly as cheaply as they can a fast hash, which is the
 * whole point. SHA-256 of a password, salted or not, is not password hashing.
 *
 * No dependency, because this needs none. The parts that are genuinely easy
 * to get wrong — the KDF itself, the RNG, the constant-time comparison — are
 * all in the standard library and used directly below.
 */

/**
 * CPU/memory cost. 2^15 with r=8 needs 128 * N * r = 32 MiB per hash.
 *
 * Node's default `maxmem` is exactly 32 MiB, so it would reject this by a
 * hair — `maxmem` is raised below rather than the cost lowered to fit a
 * default.
 */
const COST = 2 ** 15;
const BLOCK_SIZE = 8;
const PARALLELISATION = 1;
const MAX_MEMORY = 96 * 1024 * 1024;

const SALT_BYTES = 16;
const KEY_BYTES = 64;

/**
 * Rejecting a password this long is a denial-of-service defence, not a
 * strength rule: hashing cost rises with input, and an unbounded field is an
 * invitation to send a megabyte.
 */
export const MAX_PASSWORD_LENGTH = 200;

/**
 * Short passwords are the single biggest real-world weakness, so the floor is
 * a length one rather than a character-class rule. Forced symbols and digits
 * push people towards `Password1!`, which is worse than a long passphrase.
 */
export const MIN_PASSWORD_LENGTH = 10;

async function derive(
  password: string,
  salt: Buffer,
  cost: number,
  blockSize: number,
  parallelisation: number,
): Promise<Buffer> {
  return scrypt(password.normalize("NFKC"), salt, KEY_BYTES, {
    N: cost,
    r: blockSize,
    p: parallelisation,
    maxmem: MAX_MEMORY,
  });
}

/**
 * Returns `scrypt$N$r$p$<salt base64>$<hash base64>`.
 *
 * The cost parameters travel WITH the hash. Raising them later must not lock
 * out every existing account: each stored hash is verified with the
 * parameters it was created with.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(password, salt, COST, BLOCK_SIZE, PARALLELISATION);

  return [
    "scrypt",
    COST,
    BLOCK_SIZE,
    PARALLELISATION,
    salt.toString("base64"),
    hash.toString("base64"),
  ].join("$");
}

/**
 * Constant-time verification.
 *
 * Returns false rather than throwing on a malformed stored hash: a corrupt
 * row must fail the sign-in, not 500 the endpoint and tell the caller that
 * this particular account's data is unusual.
 */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const cost = Number(parts[1]);
  const blockSize = Number(parts[2]);
  const parallelisation = Number(parts[3]);
  if (
    !Number.isInteger(cost) ||
    !Number.isInteger(blockSize) ||
    !Number.isInteger(parallelisation) ||
    cost < 2 ||
    // A stored row must never be able to make this process allocate
    // arbitrary memory. Anything above what we issue is rejected outright.
    128 * cost * blockSize > MAX_MEMORY
  ) {
    return false;
  }

  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[4], "base64");
    expected = Buffer.from(parts[5], "base64");
  } catch {
    return false;
  }
  if (salt.length === 0 || expected.length !== KEY_BYTES) return false;

  let actual: Buffer;
  try {
    actual = await derive(password, salt, cost, blockSize, parallelisation);
  } catch {
    return false;
  }

  // Lengths are equal by construction above, but timingSafeEqual throws on a
  // mismatch rather than returning false, so the guard stays.
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

/**
 * Whether a stored hash was made with weaker parameters than we now issue.
 *
 * Used to transparently re-hash on a successful sign-in, which is the only
 * moment the plaintext is available to do it with.
 */
export function needsRehash(stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return true;
  return (
    Number(parts[1]) < COST ||
    Number(parts[2]) < BLOCK_SIZE ||
    Number(parts[3]) < PARALLELISATION
  );
}

let dummy: Promise<string> | undefined;

/**
 * A REAL scrypt hash of a random value, made once per process.
 *
 * A sign-in for an address nobody holds verifies against this, so "no such
 * account" costs the same as "wrong password". (A fake string in the stored
 * format is not enough: `verifyPassword` rejects a wrong-length hash before it
 * runs scrypt, which made an unknown address about 40 times faster and let the
 * form tell the two apart.)
 *
 * It is started when this module loads, so the first request after a cold start
 * does not pay for it (and so differ), and a failure is forgotten so the next
 * call tries again rather than caching a rejection.
 */
export function dummyPasswordHash(): Promise<string> {
  if (!dummy) {
    const made = hashPassword(randomBytes(24).toString("base64"));
    dummy = made;
    made.catch(() => {
      if (dummy === made) dummy = undefined;
    });
  }
  return dummy;
}

void dummyPasswordHash().catch(() => undefined);
