import { describe, expect, it } from "vitest";

import { databaseUrlProblem } from "../../scripts/catalogue-import-guard";

describe("databaseUrlProblem", () => {
  const base = "postgresql://user:pw@ep-cool-123.eu-central-1.aws.neon.tech/db";

  it("accepts a plain Neon address, with the usual query options", () => {
    expect(databaseUrlProblem(base)).toBeNull();
    expect(databaseUrlProblem(`${base}?sslmode=require`)).toBeNull();
    expect(
      databaseUrlProblem(`${base}?sslmode=require&channel_binding=require`),
    ).toBeNull();
    for (const mode of ["require", "verify-full", "verify-ca"]) {
      expect(databaseUrlProblem(`${base}?sslmode=${mode}`), mode).toBeNull();
    }
    expect(
      databaseUrlProblem(base.replace("postgresql", "postgres")),
    ).toBeNull();
  });

  it.each([
    ["a trailing dot", "postgresql://u:p@ep-a.neon.tech./db"],
    ["two hosts", "postgresql://u:p@ep-backup,ep-prod.neon.tech/db"],
    ["two hosts, bare", "postgresql://u:p@ep-backup,ep-prod/db"],
    ["a percent-encoded host", "postgresql://u:p@ep%2Da.neon.tech/db"],
    ["a bracketed host", "postgresql://u:p@[::1]/db"],
    ["a host with no dot", "postgresql://u:p@ep-backup/db"],
    ["an upper-case host", "postgresql://u:p@EP-A.neon.tech/db"],
    ["another scheme", "mysql://u:p@ep-a.neon.tech/db"],
    ["a query option that can redirect", `${base}?host=ep-prod.neon.tech`],
    ["a hostaddr option", `${base}?hostaddr=10.0.0.1`],
    ["options", `${base}?options=-c%20x%3Dy`],
    ["a good and a bad option", `${base}?sslmode=require&host=x`],
    ["an IPv4 literal", "postgresql://u:p@10.0.0.1/db"],
    ["an IPv4 literal ending in a number", "postgresql://u:p@ep-a.neon.7/db"],
    ["sslmode=disable", `${base}?sslmode=disable`],
    ["sslmode=prefer", `${base}?sslmode=prefer`],
    ["sslmode=allow", `${base}?sslmode=allow`],
    ["an empty sslmode", `${base}?sslmode=`],
    ["channel_binding=whatever", `${base}?channel_binding=x`],
    ["no address at all", "not a url"],
    ["an empty value", ""],
  ])("refuses %s", (_name, url) => {
    const problem = databaseUrlProblem(url);
    expect(problem).not.toBeNull();
    // Never quotes the address, the user or the password.
    expect(problem).not.toMatch(/ep-|neon|:pw|user/);
  });
});
