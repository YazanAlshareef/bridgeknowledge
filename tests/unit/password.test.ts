import { describe, expect, it } from "vitest";

import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  hashPassword,
  needsRehash,
  verifyPassword,
} from "@/server/auth/password";

/**
 * Password hashing is one of the few places where a plausible-looking
 * implementation and a correct one are indistinguishable by eye, so these
 * assert the properties rather than the output.
 */

describe("hashPassword", () => {
  it("never stores the password", async () => {
    const stored = await hashPassword("correct horse battery staple");
    expect(stored).not.toContain("correct");
    expect(stored).not.toContain("horse");
  });

  it("produces a different hash every time for the same password", async () => {
    // Equal hashes would mean the salt is missing or fixed, which makes the
    // whole table crackable with one rainbow table.
    const a = await hashPassword("the same password");
    const b = await hashPassword("the same password");
    expect(a).not.toBe(b);
  });

  it("records the cost parameters alongside the hash", async () => {
    // Without these, raising the cost later locks out every existing account.
    const stored = await hashPassword("a long enough password");
    const [algorithm, cost, blockSize, parallelisation] = stored.split("$");

    expect(algorithm).toBe("scrypt");
    expect(Number(cost)).toBeGreaterThanOrEqual(2 ** 14);
    expect(Number(blockSize)).toBeGreaterThanOrEqual(8);
    expect(Number(parallelisation)).toBeGreaterThanOrEqual(1);
  });
});

describe("verifyPassword", () => {
  it("accepts the right password", async () => {
    const stored = await hashPassword("a long enough password");
    expect(await verifyPassword("a long enough password", stored)).toBe(true);
  });

  it("rejects the wrong password", async () => {
    const stored = await hashPassword("a long enough password");
    expect(await verifyPassword("a long enough passwore", stored)).toBe(false);
    expect(await verifyPassword("", stored)).toBe(false);
  });

  it("rejects a malformed stored hash instead of throwing", async () => {
    // A corrupt row must fail the sign-in, not 500 the endpoint — which would
    // also tell an attacker that this particular account's data is unusual.
    for (const bad of [
      "",
      "not-a-hash",
      "scrypt$16384$8",
      "bcrypt$16384$8$1$c2FsdA==$aGFzaA==",
      "scrypt$16384$8$1$$",
      "scrypt$notanumber$8$1$c2FsdA==$aGFzaA==",
    ]) {
      expect(
        await verifyPassword("a long enough password", bad),
        `should reject ${JSON.stringify(bad)}`,
      ).toBe(false);
    }
  });

  it("refuses a stored cost that would exhaust memory", async () => {
    // A row is data, and data must never be able to make this process
    // allocate whatever it likes. 2^30 * 128 * 8 is about a terabyte.
    const hostile = `scrypt$${2 ** 30}$8$1$c2FsdA==$${"A".repeat(88)}`;
    expect(await verifyPassword("a long enough password", hostile)).toBe(false);
  });

  it("treats visually identical Unicode forms as the same password", async () => {
    // "é" composed vs decomposed. A user whose keyboard emits one form and
    // whose phone emits the other must not be locked out of their account.
    const composed = "café passphrase";
    const decomposed = "café passphrase";
    expect(composed).not.toBe(decomposed);

    const stored = await hashPassword(composed);
    expect(await verifyPassword(decomposed, stored)).toBe(true);
  });
});

describe("needsRehash", () => {
  it("is false for a hash we just made", async () => {
    expect(needsRehash(await hashPassword("a long enough password"))).toBe(
      false,
    );
  });

  it("is true for a weaker or unrecognised hash", () => {
    expect(needsRehash("scrypt$1024$8$1$c2FsdA==$aGFzaA==")).toBe(true);
    expect(needsRehash("bcrypt$whatever")).toBe(true);
  });
});

describe("length bounds", () => {
  it("sets a floor that favours length over character classes", () => {
    expect(MIN_PASSWORD_LENGTH).toBeGreaterThanOrEqual(8);
  });

  it("caps the input, because hashing cost rises with it", () => {
    // An unbounded password field is an invitation to send a megabyte and
    // make the server do the work.
    expect(MAX_PASSWORD_LENGTH).toBeLessThanOrEqual(1024);
  });
});
