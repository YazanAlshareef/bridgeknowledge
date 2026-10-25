import { afterEach, describe, expect, it, vi } from "vitest";

import {
  migrationDatabaseUrl,
  resetServerEnvCache,
  serverEnv,
} from "@/lib/env";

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

  it("rejects a placeholder host copied from an example", () => {
    // What the deploy actually had: the example value from a form hint.
    // `example.com` can never resolve, so fail here, by name, instead of
    // at the first query with a DNS error on every page.
    for (const url of [
      "postgres://user:pass@db.example.com:5432/app",
      "postgresql://u:p@example.org/db",
      "postgresql://u:p@db.invalid/db",
      "postgresql://u:p@my-db.test:5432/db",
    ]) {
      process.env.DATABASE_URL = url;
      resetServerEnvCache();
      expect(() => serverEnv(), url).toThrow(/DATABASE_URL.*placeholder/);
      expect(() => serverEnv(), url).not.toThrow(/pass|user:/);
    }
  });

  it("names a DATABASE_URL that is not a URL at all", () => {
    process.env.DATABASE_URL = "not a url";
    resetServerEnvCache();
    expect(() => serverEnv()).toThrow(/DATABASE_URL \(/);
  });

  it("uses POSTGRES_URL when DATABASE_URL is not set", () => {
    // The name Vercel's Postgres and Supabase integrations use.
    delete process.env.DATABASE_URL;
    process.env.POSTGRES_URL = "postgresql://u:p@db.neon.tech:5432/neondb";
    resetServerEnvCache();

    expect(serverEnv().DATABASE_URL).toBe(
      "postgresql://u:p@db.neon.tech:5432/neondb",
    );
  });

  it("migrates over the direct connection of the same provider", () => {
    process.env.DATABASE_URL = "postgresql://u:p@ep-1-pooler.neon.tech/db";
    process.env.DATABASE_URL_UNPOOLED = "postgresql://u:p@ep-1.neon.tech/db";
    resetServerEnvCache();

    expect(serverEnv().DATABASE_URL).toBe(
      "postgresql://u:p@ep-1-pooler.neon.tech/db",
    );
    expect(migrationDatabaseUrl()).toBe("postgresql://u:p@ep-1.neon.tech/db");
  });

  it("never pairs one provider's URL with another's direct connection", () => {
    // A POSTGRES_URL_NON_POOLING left behind by an earlier integration
    // must not send migrations to a different database from the one the
    // site reads (found in review).
    process.env.DATABASE_URL = "postgresql://u:p@ep-1.neon.tech/db";
    delete process.env.DATABASE_URL_UNPOOLED;
    process.env.POSTGRES_URL_NON_POOLING =
      "postgresql://u:p@db.old-supabase.co/postgres";
    resetServerEnvCache();

    expect(migrationDatabaseUrl()).toBe("postgresql://u:p@ep-1.neon.tech/db");
  });

  it("uses POSTGRES_URL_NON_POOLING alongside POSTGRES_URL", () => {
    delete process.env.DATABASE_URL;
    process.env.POSTGRES_URL = "postgresql://u:p@pooler.supabase.co/db";
    process.env.POSTGRES_URL_NON_POOLING = "postgresql://u:p@db.supabase.co/db";
    resetServerEnvCache();

    expect(migrationDatabaseUrl()).toBe("postgresql://u:p@db.supabase.co/db");
  });

  it("migrates over the ordinary URL when there is no direct one", () => {
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/db";
    delete process.env.DATABASE_URL_UNPOOLED;
    delete process.env.POSTGRES_URL_NON_POOLING;
    resetServerEnvCache();

    expect(migrationDatabaseUrl()).toBe("postgresql://u:p@localhost:5432/db");
  });

  it("does not let a bad build-only variable break the running site", () => {
    // Only the build step migrates. A mistyped direct URL must fail that
    // step, not every page (found in review).
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/db";
    process.env.DATABASE_URL_UNPOOLED = "not a url";
    resetServerEnvCache();

    expect(serverEnv().DATABASE_URL).toBe("postgresql://u:p@localhost:5432/db");
    expect(() => migrationDatabaseUrl()).toThrow(/DATABASE_URL_UNPOOLED/);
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

describe("admin sign-in secrets", () => {
  it("accepts a 32-byte base64 ADMIN_2FA_KEY and nothing else", async () => {
    const { adminTwoFactorKey } = await import("@/lib/env");
    const good = Buffer.from(
      Array.from({ length: 32 }, (_, i) => (i * 37 + 11) % 256),
    );
    process.env.ADMIN_2FA_KEY = good.toString("base64");
    expect(adminTwoFactorKey()?.equals(good)).toBe(true);

    // Missing, blank, too short, too long, and not base64 all read as "not
    // configured", so admin sign-in fails closed rather than skipping 2FA.
    for (const bad of [
      undefined,
      "",
      "   ",
      Buffer.alloc(16, 1).toString("base64"),
      Buffer.alloc(33, 1).toString("base64"),
      "not base64 at all!!",
      // Low entropy: all zeros, one repeated byte, a short repeating pattern.
      Buffer.alloc(32, 0).toString("base64"),
      Buffer.alloc(32, 7).toString("base64"),
      Buffer.from("abcdabcdabcdabcdabcdabcdabcdabcd").toString("base64"),
    ]) {
      if (bad === undefined) delete process.env.ADMIN_2FA_KEY;
      else process.env.ADMIN_2FA_KEY = bad;
      expect(adminTwoFactorKey()).toBeUndefined();
    }
  });

  it("needs ADMIN_BOOTSTRAP_TOKEN to be 32+ characters, not patterned, and trims it", async () => {
    const { adminBootstrapToken } = await import("@/lib/env");
    const good = "q7Zk-P2x_M9vRt4LbN8cYw3HdS6fGj1Ae5UoXiV";
    delete process.env.ADMIN_BOOTSTRAP_TOKEN;
    expect(adminBootstrapToken()).toBeUndefined();
    process.env.ADMIN_BOOTSTRAP_TOKEN = good.slice(0, 31);
    expect(adminBootstrapToken()).toBeUndefined();
    // One repeated character, or a short repeated pattern: refused.
    process.env.ADMIN_BOOTSTRAP_TOKEN = "y".repeat(40);
    expect(adminBootstrapToken()).toBeUndefined();
    process.env.ADMIN_BOOTSTRAP_TOKEN = "abcabcabcabcabcabcabcabcabcabcabcabc";
    expect(adminBootstrapToken()).toBeUndefined();
    process.env.ADMIN_BOOTSTRAP_TOKEN = good;
    expect(adminBootstrapToken()).toBe(good);
    // A pasted trailing newline or space does not break it.
    process.env.ADMIN_BOOTSTRAP_TOKEN = `${good}\n`;
    expect(adminBootstrapToken()).toBe(good);
    process.env.ADMIN_BOOTSTRAP_TOKEN = `  ${good} `;
    expect(adminBootstrapToken()).toBe(good);
  });

  it("trims ADMIN_2FA_KEY too", async () => {
    const { adminTwoFactorKey } = await import("@/lib/env");
    const good = Buffer.from(
      Array.from({ length: 32 }, (_, i) => (i * 37 + 11) % 256),
    );
    process.env.ADMIN_2FA_KEY = `${good.toString("base64")}\n`;
    expect(adminTwoFactorKey()?.equals(good)).toBe(true);
  });
});

describe("AI_AGENTS_ENABLED (D-0059)", () => {
  const base = { DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/db" };
  const read = (value?: string) => {
    process.env = { ...ORIGINAL, ...base };
    delete process.env.AI_AGENTS_ENABLED;
    if (value !== undefined) process.env.AI_AGENTS_ENABLED = value;
    resetServerEnvCache();
    return serverEnv().AI_AGENTS_ENABLED;
  };

  it("is off when unset or blank", () => {
    expect(read()).toBe(false);
    expect(read("")).toBe(false);
    expect(read("   ")).toBe(false);
  });

  it("is on only for the word true", () => {
    expect(read("true")).toBe(true);
    expect(read("false")).toBe(false);
  });

  it("is off for anything that is not exactly true, and never takes the site down", () => {
    for (const value of [
      "TRUE",
      "True",
      "1",
      "yes",
      "on",
      " true",
      "true ",
      "enabled",
    ]) {
      expect(read(value), JSON.stringify(value)).toBe(false);
    }
  });
});

describe("GEMINI_DAILY_TOKEN_LIMIT stays optional in the environment", () => {
  const base = { DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/db" };
  const read = (value?: string) => {
    process.env = { ...ORIGINAL, ...base };
    delete process.env.GEMINI_DAILY_TOKEN_LIMIT;
    if (value !== undefined) process.env.GEMINI_DAILY_TOKEN_LIMIT = value;
    resetServerEnvCache();
    return serverEnv().GEMINI_DAILY_TOKEN_LIMIT;
  };

  it("parses unset and blank as undefined (the default is applied by the gateway)", () => {
    expect(read()).toBeUndefined();
    expect(read("")).toBeUndefined();
  });

  it("parses an explicit value", () => {
    expect(read("250000")).toBe(250_000);
  });

  it("treats an invalid value as unset (the conservative default applies) instead of crashing the site", () => {
    for (const value of ["0", "abc", "-5", "999", "2000000000", "12.5"]) {
      expect(read(value), JSON.stringify(value)).toBeUndefined();
    }
  });
});
