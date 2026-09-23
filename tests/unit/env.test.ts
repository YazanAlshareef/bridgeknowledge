import { afterEach, describe, expect, it } from "vitest";

import { resetServerEnvCache, serverEnv } from "@/lib/env";

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
  resetServerEnvCache();
});

describe("serverEnv", () => {
  it("parses a valid configuration", () => {
    process.env.DATABASE_URL = "postgresql://u:p@127.0.0.1:5432/db";
    process.env.DATABASE_POOL_MAX = "5";
    resetServerEnvCache();

    const env = serverEnv();
    expect(env.DATABASE_POOL_MAX).toBe(5);
    expect(env.DATABASE_LOG_QUERIES).toBe(false);
  });

  it("rejects a non-postgres DATABASE_URL", () => {
    process.env.DATABASE_URL = "mysql://u:p@127.0.0.1:3306/db";
    resetServerEnvCache();
    expect(() => serverEnv()).toThrow(/DATABASE_URL/);
  });

  it("names the missing variable without printing any value", () => {
    delete process.env.DATABASE_URL;
    process.env.DATABASE_POOL_MAX = "not-a-number";
    resetServerEnvCache();

    try {
      serverEnv();
      throw new Error("expected serverEnv to throw");
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain("DATABASE_URL");
      // A thrown env error must never echo the offending value into logs.
      expect(message).not.toContain("not-a-number");
    }
  });
});
