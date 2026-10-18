import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/**
 * The second factor for administrators (D-0052): TOTP (RFC 6238, SHA-1, six
 * digits, thirty seconds) and one-time recovery codes. Pure and built on
 * `node:crypto` alone, so there is no dependency to audit and nothing here
 * touches the database or the environment: the key is always passed in.
 */

export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;
/** Steps either side of "now" that are still accepted (clock drift). */
export const TOTP_WINDOW = 1;
export const RECOVERY_CODE_COUNT = 10;

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

/** Null for anything that is not base32 (case and `=` padding are ignored). */
export function base32Decode(text: string): Buffer | null {
  const clean = text.replace(/=+$/, "").toUpperCase();
  if (!/^[A-Z2-7]+$/.test(clean)) return null;
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    value = (value << 5) | BASE32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** 160 bits, the size RFC 4226 recommends for an HMAC-SHA-1 secret. */
export function generateTotpSecret(): Buffer {
  return randomBytes(20);
}

export function totpStepAt(nowMs: number): number {
  return Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
}

/** RFC 4226 HOTP. `counter` is a non-negative safe integer. */
export function hotp(secret: Uint8Array, counter: number): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", secret).update(message).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    (digest[offset + 1]! << 16) |
    (digest[offset + 2]! << 8) |
    digest[offset + 3]!;
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

/** Six ASCII digits, spaces ignored; null otherwise. */
export function normaliseTotpCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.replace(/\s+/g, "");
  return /^[0-9]{6}$/.test(code) ? code : null;
}

/**
 * The time step `code` is valid for, or null.
 *
 * `lastAcceptedStep` is the replay guard: a code for that step, or any earlier
 * one, is refused even though it is inside the window, so one observed code
 * cannot be used twice. Every step in the window is compared, without an early
 * exit, so the time taken does not say which one matched.
 */
export function verifyTotp(
  secret: Uint8Array,
  code: unknown,
  nowMs: number,
  lastAcceptedStep: number | null,
): number | null {
  const given = normaliseTotpCode(code);
  if (given === null) return null;
  const current = totpStepAt(nowMs);
  const givenBytes = Buffer.from(given);
  let matched: number | null = null;
  for (
    let step = current - TOTP_WINDOW;
    step <= current + TOTP_WINDOW;
    step++
  ) {
    const expected = Buffer.from(hotp(secret, step));
    if (
      timingSafeEqual(expected, givenBytes) &&
      (lastAcceptedStep === null || step > lastAcceptedStep)
    ) {
      matched = step;
    }
  }
  return matched;
}

/** The `otpauth://` link an authenticator app reads (the key-value form of the QR code). */
export function otpauthUri(params: {
  issuer: string;
  account: string;
  /** base32 */
  secret: string;
}): string {
  const issuer = encodeURIComponent(params.issuer);
  return (
    `otpauth://totp/${issuer}:${encodeURIComponent(params.account)}` +
    `?secret=${params.secret}&issuer=${issuer}&algorithm=SHA1` +
    `&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`
  );
}

// ---- encryption at rest ---------------------------------------------------

function checkKey(key: Uint8Array): void {
  if (key.length !== 32) throw new Error("The 2FA key must be 32 bytes.");
}

/**
 * One purpose, one key: the root `ADMIN_2FA_KEY` is never used directly. HKDF
 * (SHA-256) makes a separate key for encrypting authenticator secrets and for
 * keying the recovery-code hashes, so a weakness in one use cannot be turned
 * on the other.
 */
function derive(
  root: Uint8Array,
  purpose: "aes" | "recovery" | "bootstrap-token",
): Buffer {
  checkKey(root);
  return Buffer.from(
    hkdfSync(
      "sha256",
      root,
      Buffer.alloc(0),
      `bridgeknowledge:admin-2fa:${purpose}:v1`,
      32,
    ),
  );
}

/**
 * One byte (two hex characters) naming the root key, stored in every blob. It
 * is not secret and says nothing useful about the key; it exists so that after
 * a key change the failure is "the key changed" and not an opaque error.
 */
export function keyId(root: Uint8Array): string {
  checkKey(root);
  return createHash("sha256")
    .update("bridgeknowledge:admin-2fa:key-id")
    .update(root)
    .digest("hex")
    .slice(0, 2);
}

/** The blob was made under a different `ADMIN_2FA_KEY` than the one in use. */
export class TwoFactorKeyChangedError extends Error {
  constructor() {
    super("The 2FA key has changed since this secret was stored.");
    this.name = "TwoFactorKeyChangedError";
  }
}

const TAG_BYTES = 16;

/**
 * AES-256-GCM, `v1.<key id>.<nonce>.<tag>.<ciphertext>` (base64url). `owner` is
 * bound in as additional authenticated data, so a blob copied onto another
 * user's row does not decrypt.
 */
export function encryptSecret(
  plain: Uint8Array,
  root: Uint8Array,
  owner: string,
): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", derive(root, "aes"), nonce, {
    authTagLength: TAG_BYTES,
  });
  cipher.setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return [
    "v1",
    keyId(root),
    nonce.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    body.toString("base64url"),
  ].join(".");
}

/**
 * Throws `TwoFactorKeyChangedError` when another key made the blob, and an
 * ordinary error for a wrong owner, a tampered, shortened or malformed blob.
 */
export function decryptSecret(
  blob: string,
  root: Uint8Array,
  owner: string,
): Buffer {
  const [version, kid, nonce, tag, body, ...rest] = blob.split(".");
  if (version !== "v1" || !kid || !nonce || !tag || !body || rest.length > 0) {
    throw new Error("Unreadable 2FA secret.");
  }
  if (kid !== keyId(root)) throw new TwoFactorKeyChangedError();
  const tagBytes = Buffer.from(tag, "base64url");
  // GCM would accept a truncated tag unless told the length; refuse it.
  if (tagBytes.length !== TAG_BYTES) throw new Error("Unreadable 2FA secret.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    derive(root, "aes"),
    Buffer.from(nonce, "base64url"),
    { authTagLength: TAG_BYTES },
  );
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(tagBytes);
  return Buffer.concat([
    decipher.update(Buffer.from(body, "base64url")),
    decipher.final(),
  ]);
}

// ---- recovery codes -------------------------------------------------------

/** 32 characters, no 0/1/l/o, so a code read off paper is not misread. */
const RECOVERY_ALPHABET = "23456789abcdefghijkmnpqrstuvwxyz";
const RECOVERY_LENGTH = 12;

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    const bytes = randomBytes(RECOVERY_LENGTH);
    let raw = "";
    for (const byte of bytes) raw += RECOVERY_ALPHABET[byte & 31];
    codes.add(`${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`);
  }
  return [...codes];
}

/** The 12 characters of a typed code (dashes and spaces dropped), or null. */
export function normaliseRecoveryCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.replace(/[\s-]+/g, "").toLowerCase();
  if (code.length !== RECOVERY_LENGTH) return null;
  for (const char of code) if (!RECOVERY_ALPHABET.includes(char)) return null;
  return code;
}

/**
 * Keyed hash (HMAC-SHA-256) of a recovery code. A code has 60 bits, which an
 * unkeyed hash would let someone with a copy of the table search; the key lives
 * outside the database. Throws on a malformed code; callers validate first.
 */
export function hashRecoveryCode(code: string, root: Uint8Array): string {
  const normal = normaliseRecoveryCode(code);
  if (normal === null) throw new Error("Not a recovery code.");
  return createHmac("sha256", derive(root, "recovery"))
    .update(`recovery:${normal}`)
    .digest("hex");
}

// ---- enrolment codes ------------------------------------------------------

/** 20 characters of the recovery alphabet: 100 bits, shown as 5-5-5-5. */
const ENROLMENT_CODE_LENGTH = 20;

/**
 * The one-time code `pnpm admin:promote` and `pnpm admin:reset-2fa` print so a
 * promoted account can set up its first authenticator. Whoever knows only the
 * password cannot.
 */
export function generateEnrolmentCode(): string {
  let raw = "";
  for (const byte of randomBytes(ENROLMENT_CODE_LENGTH)) {
    raw += RECOVERY_ALPHABET[byte & 31];
  }
  return raw.match(/.{5}/g)!.join("-");
}

/** The 20 characters of a typed code (dashes and spaces dropped), or null. */
export function normaliseEnrolmentCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.replace(/[\s-]+/g, "").toLowerCase();
  if (code.length !== ENROLMENT_CODE_LENGTH) return null;
  for (const char of code) if (!RECOVERY_ALPHABET.includes(char)) return null;
  return code;
}

/**
 * SHA-256 of the normalised code. Unkeyed on purpose: it has 100 bits, so a
 * copy of the table cannot be searched, and `pnpm admin:promote` can make one
 * without `ADMIN_2FA_KEY`. Throws on a malformed code; callers validate first.
 */
export function hashEnrolmentCode(code: string): string {
  const normal = normaliseEnrolmentCode(code);
  if (normal === null) throw new Error("Not an enrolment code.");
  return createHash("sha256").update(`enrolment:${normal}`).digest("hex");
}

/** Equal hashes, compared in constant time. */
export function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Like `verifyTotp`, but also says when the code is right for a step that was
 * already used (`replayed`), so the sign-in can say "wait for a new code"
 * instead of "not valid".
 */
export function checkTotp(
  secret: Uint8Array,
  code: unknown,
  nowMs: number,
  lastAcceptedStep: number | null,
):
  | { status: "ok"; step: number }
  | { status: "replayed" }
  | { status: "wrong" } {
  const step = verifyTotp(secret, code, nowMs, lastAcceptedStep);
  if (step !== null) return { status: "ok", step };
  if (
    lastAcceptedStep !== null &&
    verifyTotp(secret, code, nowMs, null) !== null
  ) {
    return { status: "replayed" };
  }
  return { status: "wrong" };
}

/**
 * A keyed fingerprint of the first-administrator setup token (twelve hex
 * characters of an HMAC under a key derived for this purpose). It is written to
 * the audit trail when the token is used, so the same token can never be used
 * again, without the token itself ever being stored. A different key gives a
 * different fingerprint, so changing `ADMIN_2FA_KEY` forgets spent tokens.
 */
export function tokenFingerprint(token: string, root: Uint8Array): string {
  return createHmac("sha256", derive(root, "bootstrap-token"))
    .update(token)
    .digest("hex")
    .slice(0, 12);
}

/**
 * A key-independent digest of the setup token: twelve hex characters of
 * SHA-256 over a domain string and the token. Written beside the keyed
 * fingerprint so a spent token is still recognised after `ADMIN_2FA_KEY` is
 * rotated or while it is missing. 48 bits of a 32+ character secret's hash
 * reveal nothing usable.
 */
export function tokenDigest(token: string): string {
  return createHash("sha256")
    .update(`bridgeknowledge:bootstrap-token:${token}`)
    .digest("hex")
    .slice(0, 12);
}
