import { describe, expect, it } from "vitest";

import { summariseHealth } from "@/server/services/health.service";

import journal from "../../drizzle/meta/_journal.json";

const reachable = { status: "ok" as const, latencyMs: 3 };

describe("summariseHealth", () => {
  it("is ok only when the database answers and every migration is applied", () => {
    const report = summariseHealth(reachable, { applied: 6, expected: 6 });
    expect(report.status).toBe("ok");
    expect(report.checks.migrations).toEqual({
      status: "ok",
      applied: 6,
      expected: 6,
    });
  });

  it("flags a reachable database that was never migrated", () => {
    // The failure a fresh deploy hits: DATABASE_URL is right, the tables
    // are not there, and every page fails. The report has to say so.
    const report = summariseHealth(reachable, { applied: 0, expected: 6 });
    expect(report.status).toBe("degraded");
    expect(report.checks.migrations.status).toBe("pending");
  });

  it("flags a database that is behind the code", () => {
    const report = summariseHealth(reachable, { applied: 5, expected: 6 });
    expect(report.status).toBe("degraded");
    expect(report.checks.migrations.status).toBe("pending");
  });

  it("says when the database is not configured at all", () => {
    const report = summariseHealth(
      { status: "not_configured", latencyMs: null },
      null,
    );
    expect(report.status).toBe("degraded");
    expect(report.checks.database.status).toBe("not_configured");
    expect(report.checks.migrations).toEqual({
      status: "unknown",
      applied: null,
      // However many this build of the code has.
      expected: journal.entries.length,
    });
  });
});
