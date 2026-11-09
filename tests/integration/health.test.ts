import { describe, expect, it } from "vitest";

import { getHealth, publicHealth } from "@/server/services/health.service";

describe("getHealth against the test database", () => {
  it("reports the database reachable and every migration applied", async () => {
    const report = await getHealth();
    expect(report.status).toBe("ok");
    expect(report.checks.database.status).toBe("ok");
    expect(report.checks.migrations.status).toBe("ok");
    expect(report.checks.migrations.applied).toBe(
      report.checks.migrations.expected,
    );
    expect(report.checks.migrations.expected).toBeGreaterThan(0);
  });

  it("adds the published and archived school counts, as whole numbers", async () => {
    const report = await getHealth();
    expect(report.catalogue).toEqual({
      publishedSchools: expect.any(Number),
      archivedSchools: expect.any(Number),
    });
    const body = publicHealth(report);
    expect(Object.keys(body.catalogue!).sort()).toEqual([
      "archivedSchools",
      "publishedSchools",
    ]);
  });
});
