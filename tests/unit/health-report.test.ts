import { describe, expect, it } from "vitest";

import {
  publicHealth,
  summariseHealth,
  withCatalogue,
} from "@/server/services/health.service";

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

describe("publicHealth", () => {
  it("keeps the verdict and each check's status, and drops the numbers", () => {
    const report = summariseHealth(
      { status: "ok", latencyMs: 3 },
      { applied: 6, expected: 6 },
    );
    expect(publicHealth(report)).toEqual({
      status: "ok",
      checks: {
        database: { status: "ok" },
        migrations: { status: "ok" },
      },
    });
  });

  it("still says which check is failing, for a deploy to diagnose", () => {
    const report = summariseHealth(
      { status: "ok", latencyMs: 3 },
      { applied: 5, expected: 6 },
    );
    const body = publicHealth(report);
    expect(body.status).toBe("degraded");
    expect(body.checks.migrations.status).toBe("pending");
    expect(JSON.stringify(body)).not.toMatch(/latency|applied|expected/);
  });
});

describe("publicHealth: catalogue counts", () => {
  const ok = () =>
    summariseHealth(
      { status: "ok", latencyMs: 3 },
      { applied: 6, expected: 6 },
    );

  it("adds the published and archived school counts when they are known", () => {
    const body = publicHealth(
      withCatalogue(ok(), { publishedSchools: 19, archivedSchools: 20 }),
    );
    expect(body.catalogue).toEqual({
      publishedSchools: 19,
      archivedSchools: 20,
    });
    expect(body.status).toBe("ok");
  });

  it("leaves the key out when the counts could not be read, and never changes the verdict", () => {
    const body = publicHealth(withCatalogue(ok(), null));
    expect("catalogue" in body).toBe(false);
    expect(body.status).toBe("ok");
  });

  it("exposes nothing but two whole numbers", () => {
    const body = publicHealth(
      withCatalogue(ok(), { publishedSchools: 19, archivedSchools: 20 }),
    );
    expect(Object.keys(body.catalogue!).sort()).toEqual([
      "archivedSchools",
      "publishedSchools",
    ]);
    expect(JSON.stringify(body)).not.toMatch(/slug|name|latency|applied/);
  });
});
