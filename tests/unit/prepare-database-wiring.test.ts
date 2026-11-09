import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

/** The deploy script's order is a safety property, so it is pinned as text. */
const text = readFileSync("scripts/prepare-database.ts", "utf8");

describe("scripts/prepare-database.ts wiring", () => {
  it("returns early outside Vercel production, before any database work", () => {
    const early = text.indexOf('environment !== "production"');
    const load = text.indexOf("runCatalogueDeployLoad(");
    const migrate = text.indexOf("prepareDatabase(migrationUrl)");
    expect(early).toBeGreaterThan(-1);
    expect(early).toBeLessThan(migrate);
    expect(early).toBeLessThan(load);
  });

  it("loads the catalogue only after the migrations have run", () => {
    expect(text.indexOf("prepareDatabase(migrationUrl)")).toBeLessThan(
      text.indexOf("runCatalogueDeployLoad("),
    );
    expect(text.match(/runCatalogueDeployLoad\(/g)).toHaveLength(1);
  });

  it("uses the same address as the migrations and passes no approval itself", () => {
    expect(text).toMatch(
      /runCatalogueDeployLoad\(\{ url: migrationUrl, env: process\.env \}\)/,
    );
    expect(text).not.toMatch(/APPROVE CATALOGUE LOAD/);
  });

  it("lets a failure fail the build (the catch exits 1)", () => {
    expect(text).toMatch(/process\.exit\(1\)/);
  });
});

describe("the deploy load never runs from anywhere else", () => {
  it("only prepare-database.ts imports the deploy runner", () => {
    for (const file of [
      "scripts/database-setup.ts",
      "scripts/seed.ts",
      "scripts/import-catalogue.ts",
    ]) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/catalogue-deploy"/);
    }
  });
});
