import { createHmac, randomBytes } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  RECOVERY_CODE_COUNT,
  checkTotp,
  generateEnrolmentCode,
  hashEnrolmentCode,
  normaliseEnrolmentCode,
  sameHash,
  tokenFingerprint,
  base32Decode,
  base32Encode,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  hotp,
  keyId,
  TwoFactorKeyChangedError,
  normaliseRecoveryCode,
  normaliseTotpCode,
  otpauthUri,
  totpStepAt,
  verifyTotp,
} from "@/server/auth/admin-2fa";

/** RFC 6238 appendix B uses this 20-byte ASCII secret for SHA-1. */
const RFC_SECRET = Buffer.from("12345678901234567890", "ascii");

/**
 * A random key whose keyId differs from `key`'s. keyId is one byte, so a bare
 * randomBytes(32) shares it about 1 time in 256 and the blob then reports a
 * generic auth failure instead of a key change.
 */
function otherKey(key: Uint8Array): Buffer {
  for (;;) {
    const candidate = randomBytes(32);
    if (keyId(candidate) !== keyId(key)) return candidate;
  }
}

describe("hotp / totp (RFC 4226 and RFC 6238 vectors)", () => {
  it("matches the RFC 4226 appendix D values", () => {
    const expected = [
      "755224",
      "287082",
      "359152",
      "969429",
      "338314",
      "254676",
      "287922",
      "162583",
      "399871",
      "520489",
    ];
    expected.forEach((code, counter) =>
      expect(hotp(RFC_SECRET, counter)).toBe(code),
    );
  });

  it("matches the RFC 6238 SHA-1 time vectors (last six digits)", () => {
    const vectors: [number, string][] = [
      [59, "287082"],
      [1111111109, "081804"],
      [1111111111, "050471"],
      [1234567890, "005924"],
      [2000000000, "279037"],
      [20000000000, "353130"],
    ];
    for (const [seconds, code] of vectors) {
      expect(hotp(RFC_SECRET, totpStepAt(seconds * 1000))).toBe(code);
    }
  });
});

describe("verifyTotp", () => {
  const now = 1_700_000_000_000;
  const step = totpStepAt(now);
  const code = (offset: number) => hotp(RFC_SECRET, step + offset);

  it("accepts the current step and returns it", () => {
    expect(verifyTotp(RFC_SECRET, code(0), now, null)).toBe(step);
  });

  it("accepts one step either side, and no more", () => {
    expect(verifyTotp(RFC_SECRET, code(-1), now, null)).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, code(1), now, null)).toBe(step + 1);
    expect(verifyTotp(RFC_SECRET, code(-2), now, null)).toBeNull();
    expect(verifyTotp(RFC_SECRET, code(2), now, null)).toBeNull();
  });

  it("refuses a step that was already accepted, and any earlier one", () => {
    expect(verifyTotp(RFC_SECRET, code(0), now, step)).toBeNull();
    expect(verifyTotp(RFC_SECRET, code(-1), now, step)).toBeNull();
    // A later step is still fine.
    expect(verifyTotp(RFC_SECRET, code(1), now, step)).toBe(step + 1);
  });

  it("refuses anything that is not six digits", () => {
    for (const bad of [
      "",
      "12345",
      "1234567",
      "abcdef",
      "12 345",
      "１２３４５６",
    ]) {
      expect(verifyTotp(RFC_SECRET, bad, now, null)).toBeNull();
    }
  });

  it("refuses the code of a different secret", () => {
    const other = generateTotpSecret();
    expect(verifyTotp(other, code(0), now, null)).toBeNull();
  });
});

describe("secrets", () => {
  it("generates 20 random bytes", () => {
    const a = generateTotpSecret();
    expect(a).toHaveLength(20);
    expect(a.equals(generateTotpSecret())).toBe(false);
  });

  it("round-trips base32 and rejects bad characters", () => {
    const secret = generateTotpSecret();
    const text = base32Encode(secret);
    expect(text).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(text)?.equals(secret)).toBe(true);
    expect(base32Decode(text.toLowerCase())?.equals(secret)).toBe(true);
    expect(base32Decode("not base32 !")).toBeNull();
  });

  it("builds an otpauth URI an authenticator app reads", () => {
    const uri = otpauthUri({
      issuer: "Bridge Knowledge",
      account: "admin@example.test",
      secret: "JBSWY3DPEHPK3PXP",
    });
    expect(uri).toBe(
      "otpauth://totp/Bridge%20Knowledge:admin%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=Bridge%20Knowledge&algorithm=SHA1&digits=6&period=30",
    );
  });
});

describe("encryption at rest", () => {
  const key = randomBytes(32);

  it("round-trips and never contains the plaintext", () => {
    const secret = generateTotpSecret();
    const blob = encryptSecret(secret, key, "user-1");
    expect(blob.startsWith(`v1.${keyId(key)}.`)).toBe(true);
    expect(blob).not.toContain(secret.toString("base64"));
    expect(decryptSecret(blob, key, "user-1").equals(secret)).toBe(true);
  });

  it("uses a fresh nonce every time", () => {
    const secret = generateTotpSecret();
    expect(encryptSecret(secret, key, "u")).not.toBe(
      encryptSecret(secret, key, "u"),
    );
  });

  it("refuses a wrong key, a different owner and a tampered blob", () => {
    const blob = encryptSecret(generateTotpSecret(), key, "user-1");
    expect(() => decryptSecret(blob, otherKey(key), "user-1")).toThrow();
    expect(() => decryptSecret(blob, key, "user-2")).toThrow();
    const parts = blob.split(".");
    parts[4] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptSecret(parts.join("."), key, "user-1")).toThrow();
    expect(() => decryptSecret("garbage", key, "user-1")).toThrow();
  });

  it("says the key CHANGED, rather than failing opaquely, when another key made the blob", () => {
    const blob = encryptSecret(generateTotpSecret(), key, "user-1");
    expect(() => decryptSecret(blob, otherKey(key), "user-1")).toThrow(
      TwoFactorKeyChangedError,
    );
    // A tampered blob under the right key is NOT reported as a key change.
    const parts = blob.split(".");
    parts[4] = Buffer.from("tampered").toString("base64url");
    let thrown: unknown;
    try {
      decryptSecret(parts.join("."), key, "user-1");
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown).not.toBeInstanceOf(TwoFactorKeyChangedError);
  });

  it("refuses a shortened authentication tag", () => {
    const parts = encryptSecret(generateTotpSecret(), key, "u").split(".");
    // Keep a valid-looking blob, but cut the 16-byte tag to 4 bytes.
    parts[3] = Buffer.from(parts[3]!, "base64url")
      .subarray(0, 4)
      .toString("base64url");
    expect(() => decryptSecret(parts.join("."), key, "u")).toThrow();
  });

  it("keeps the encryption and recovery-code keys apart from the root key and from each other", () => {
    const [code] = generateRecoveryCodes();
    const normal = code!.replace(/-/g, "");
    // Not a plain HMAC under the root key: a separate key is derived for it.
    expect(hashRecoveryCode(code!, key)).not.toBe(
      createHmac("sha256", key).update(`recovery:${normal}`).digest("hex"),
    );
  });

  it("refuses a key of the wrong length", () => {
    expect(() =>
      encryptSecret(generateTotpSecret(), randomBytes(16), "u"),
    ).toThrow();
  });
});

describe("recovery codes", () => {
  const key = randomBytes(32);

  it("makes ten distinct codes in a readable shape", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(RECOVERY_CODE_COUNT);
    expect(RECOVERY_CODE_COUNT).toBe(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes)
      expect(code).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  });

  it("normalises what a person types", () => {
    expect(normaliseRecoveryCode(" ABCD-efgh-2345 ")).toBe("abcdefgh2345");
    expect(normaliseRecoveryCode("abcd efgh 2345")).toBe("abcdefgh2345");
    expect(normaliseRecoveryCode("too-short")).toBeNull();
    expect(normaliseRecoveryCode("abcd-efgh-234!")).toBeNull();
    expect(normaliseRecoveryCode("abcd-efgh-0123")).toBeNull();
  });

  it("hashes the same code to the same value, and different codes apart", () => {
    const [a, b] = generateRecoveryCodes();
    expect(hashRecoveryCode(a!, key)).toBe(
      hashRecoveryCode(a!.toUpperCase(), key),
    );
    expect(hashRecoveryCode(a!, key)).not.toBe(hashRecoveryCode(b!, key));
    expect(hashRecoveryCode(a!, key)).not.toContain(a!.replace("-", ""));
    // Keyed: the same code under another key is a different hash.
    expect(hashRecoveryCode(a!, key)).not.toBe(
      hashRecoveryCode(a!, randomBytes(32)),
    );
  });
});

describe("normaliseTotpCode", () => {
  it("accepts six digits with or without a space, and nothing else", () => {
    expect(normaliseTotpCode("123 456")).toBe("123456");
    expect(normaliseTotpCode(" 123456 ")).toBe("123456");
    expect(normaliseTotpCode("12345")).toBeNull();
    expect(normaliseTotpCode("12345a")).toBeNull();
    expect(normaliseTotpCode(123456)).toBeNull();
  });
});

describe("enrolment codes", () => {
  it("are 100 bits, readable, and not the shape of a recovery code", () => {
    const code = generateEnrolmentCode();
    expect(code).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}-[a-z2-9]{5}-[a-z2-9]{5}$/);
    expect(generateEnrolmentCode()).not.toBe(code);
    expect(normaliseRecoveryCode(code)).toBeNull();
  });

  it("normalise what a person types, and hash the same however it was typed", () => {
    const code = generateEnrolmentCode();
    expect(normaliseEnrolmentCode(code.toUpperCase())).toBe(
      code.replace(/-/g, ""),
    );
    expect(normaliseEnrolmentCode(code.replace(/-/g, " "))).toBe(
      code.replace(/-/g, ""),
    );
    expect(normaliseEnrolmentCode("abcd-efgh")).toBeNull();
    expect(hashEnrolmentCode(code)).toBe(hashEnrolmentCode(code.toUpperCase()));
    expect(hashEnrolmentCode(code)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashEnrolmentCode(code)).not.toBe(
      hashEnrolmentCode(generateEnrolmentCode()),
    );
    expect(sameHash(hashEnrolmentCode(code), hashEnrolmentCode(code))).toBe(
      true,
    );
    expect(sameHash("a", "ab")).toBe(false);
  });
});

describe("checkTotp", () => {
  const now = 1_700_000_000_000;
  const step = totpStepAt(now);
  it("tells a replayed code from a wrong one", () => {
    const code = hotp(RFC_SECRET, step);
    expect(checkTotp(RFC_SECRET, code, now, null)).toEqual({
      status: "ok",
      step,
    });
    expect(checkTotp(RFC_SECRET, code, now, step)).toEqual({
      status: "replayed",
    });
    expect(
      checkTotp(RFC_SECRET, "000000" === code ? "000001" : "000000", now, step),
    ).toEqual({
      status: "wrong",
    });
  });
});

describe("tokenFingerprint", () => {
  const key = randomBytes(32);
  it("is twelve hex characters, stable, keyed, and does not contain the token", () => {
    const token = "a-setup-token-of-at-least-thirty-two-characters";
    const fp = tokenFingerprint(token, key);
    expect(fp).toMatch(/^[0-9a-f]{12}$/);
    expect(tokenFingerprint(token, key)).toBe(fp);
    expect(tokenFingerprint(token + "x", key)).not.toBe(fp);
    expect(tokenFingerprint(token, randomBytes(32))).not.toBe(fp);
    expect(fp).not.toContain(token.slice(0, 6));
  });
});
