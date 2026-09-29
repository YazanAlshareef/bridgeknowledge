import { randomUUID } from "node:crypto";

import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { db } from "@/server/db/client";
import { rateLimitBuckets } from "@/server/db/schema";
import {
  clearAttempts,
  clearAttemptsWithPrefix,
  consumeAttempt,
  type RateLimit,
} from "@/server/security/rate-limit";

/**
 * The shared rate limiter, against the real table. The point of moving it
 * out of memory was that the count holds across instances, so the tests
 * that matter are the ones about concurrency and windows, not arithmetic.
 */

const prefix = `test-${randomUUID()}:`;
const key = (name: string) => `${prefix}${name}`;
const FIVE: RateLimit = { limit: 5, windowMs: 60_000, message: "slow down" };

afterAll(() => clearAttemptsWithPrefix(prefix));

async function attempt(k: string, limit = FIVE): Promise<"ok" | string> {
  try {
    await consumeAttempt(k, limit);
    return "ok";
  } catch (error) {
    return (error as { code: string }).code;
  }
}

describe("consumeAttempt", () => {
  it("allows up to the limit, then refuses", async () => {
    const k = key("basic");
    const results = [];
    for (let i = 0; i < 7; i += 1) results.push(await attempt(k));
    expect(results).toEqual([
      "ok",
      "ok",
      "ok",
      "ok",
      "ok",
      "rate_limited",
      "rate_limited",
    ]);
  });

  it("counts correctly when many requests arrive at once", async () => {
    // What an in-memory counter per instance could not do, and what a
    // read-then-write would get wrong: 20 simultaneous attempts against a
    // limit of 5 let exactly 5 through.
    const k = key("burst");
    const results = await Promise.all(
      Array.from({ length: 20 }, () => attempt(k)),
    );
    expect(results.filter((r) => r === "ok")).toHaveLength(5);
    expect(results.filter((r) => r === "rate_limited")).toHaveLength(15);
  });

  it("starts a fresh window once the old one has expired", async () => {
    const k = key("window");
    for (let i = 0; i < 6; i += 1) await attempt(k);
    expect(await attempt(k)).toBe("rate_limited");

    // Move the window into the past rather than waiting a minute.
    await db()
      .update(rateLimitBuckets)
      .set({ resetAt: sql`now() - interval '1 second'` })
      .where(eq(rateLimitBuckets.key, k));

    expect(await attempt(k)).toBe("ok");
    const [row] = await db()
      .select({ count: rateLimitBuckets.count })
      .from(rateLimitBuckets)
      .where(eq(rateLimitBuckets.key, k));
    expect(row.count).toBe(1);
  });

  it("keeps keys apart", async () => {
    for (let i = 0; i < 6; i += 1) await attempt(key("a"));
    expect(await attempt(key("a"))).toBe("rate_limited");
    expect(await attempt(key("b"))).toBe("ok");
  });

  it("forgets a key when cleared", async () => {
    const k = key("clear");
    for (let i = 0; i < 6; i += 1) await attempt(k);
    await clearAttempts(k);
    expect(await attempt(k)).toBe("ok");
  });
});

describe("clearAttemptsWithPrefix", () => {
  it("treats % and _ in the prefix literally", async () => {
    const other = key("x");
    await attempt(other);
    // "%" would match everything if it were not escaped.
    await clearAttemptsWithPrefix(`${prefix}%`);
    const rows = await db()
      .select({ key: rateLimitBuckets.key })
      .from(rateLimitBuckets)
      .where(eq(rateLimitBuckets.key, other));
    expect(rows).toHaveLength(1);
  });
});
