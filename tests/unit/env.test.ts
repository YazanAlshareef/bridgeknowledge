import { afterEach, describe, expect, it, vi } from "vitest";

import { resetServerEnvCache, serverEnv } from "@/lib/env";

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
  resetServerEnvCache();
});

describe("publicEnv", () => {
  // `publicEnv` is parsed once at module load, so each case needs its own
  // fresh module instance rather than sharing the one imported above.
  async function loadPublicEnv() {
    vi.resetModules();
    const mod = await import("@/lib/env");
    return mod.publicEnv;
  }

  it("uses an explicitly set NEXT_PUBLIC_APP_URL", async () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://bridgeknowledge.example";
    delete process.env.VERCEL_URL;

    expect((await loadPublicEnv()).NEXT_PUBLIC_APP_URL).toBe(
      "https://bridgeknowledge.example",
    );
  });

  it("falls back to VERCEL_URL when the variable is unset", async () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    process.env.VERCEL_URL = "bridgeknowledge-abc123.vercel.app";

    expect((await loadPublicEnv()).NEXT_PUBLIC_APP_URL).toBe(
      "https://bridgeknowledge-abc123.vercel.app",
    );
  });

  it("falls back to VERCEL_URL when the variable is a blank string", async () => {
    // The exact shape of the real failure: a dashboard variable added with
    // no value reaches this schema as "", not as undefined, so `.default()`
    // alone never sees it — every page's build crashed with "Invalid URL"
    // until this case was handled explicitly.
    process.env.NEXT_PUBLIC_APP_URL = "";
    process.env.VERCEL_URL = "bridgeknowledge-abc123.vercel.app";

    expect((await loadPublicEnv()).NEXT_PUBLIC_APP_URL).toBe(
      "https://bridgeknowledge-abc123.vercel.app",
    );
  });

  it("falls back to localhost when neither variable is set", async () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.VERCEL_URL;

    expect((await loadPublicEnv()).NEXT_PUBLIC_APP_URL).toBe(
      "http://localhost:3000",
    );
  });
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
