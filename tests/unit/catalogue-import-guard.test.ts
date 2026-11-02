import { describe, expect, it } from "vitest";

import {
  APPROVAL_PHRASE,
  importProblem,
  parseArgs,
} from "../../scripts/catalogue-import-guard";

const LOCAL = "postgresql://u:secretpw@127.0.0.1:5432/db";
const NEON =
  "postgresql://dbuser9:secretpw@ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech/neondb";
const PROD_HOST = "ep-live-name-999999.eu-central-1.aws.neon.tech";
const remote = { allowRemoteHost: true, approval: null };
const env = {
  CATALOGUE_IMPORT_ALLOW_REMOTE: "1",
  CATALOGUE_PRODUCTION_HOST: PROD_HOST,
};

describe("parseArgs", () => {
  it("is a dry run unless --apply is given", () => {
    const r = parseArgs([]);
    expect("args" in r && r.args.apply).toBe(false);
    const a = parseArgs(["--apply"]);
    expect("args" in a && a.args.apply).toBe(true);
  });
  it("rejects unknown flags and valueless --file", () => {
    expect(parseArgs(["--force"])).toEqual({
      problem: "Unknown option --force.",
    });
    expect(parseArgs(["--file"])).toHaveProperty("problem");
    expect(parseArgs(["--file", "--apply"])).toHaveProperty("problem");
  });
  it("reads every flag", () => {
    const r = parseArgs([
      "--file",
      "x.json",
      "--apply",
      "--publish",
      "--archive-demo",
      "--allow-remote-host",
      "--approval",
      "hi",
    ]);
    expect(r).toEqual({
      args: {
        file: "x.json",
        apply: true,
        publish: true,
        archiveDemo: true,
        allowRemoteHost: true,
        approval: "hi",
      },
    });
  });
});

describe("importProblem", () => {
  it("allows local hosts without ceremony", () => {
    for (const host of ["localhost", "127.0.0.1", "[::1]", "postgres", "db"]) {
      expect(
        importProblem(`postgresql://u:p@${host}:5432/x`, remote, {}),
      ).toBeNull();
    }
    expect(
      importProblem(LOCAL, { allowRemoteHost: false, approval: null }, {}),
    ).toBeNull();
  });
  it("refuses a remote host with only the flag, or only the env var", () => {
    expect(
      importProblem(NEON, remote, { CATALOGUE_PRODUCTION_HOST: PROD_HOST }),
    ).toMatch(/BOTH/);
    expect(
      importProblem(NEON, { allowRemoteHost: false, approval: null }, env),
    ).toMatch(/BOTH/);
    expect(
      importProblem(NEON, remote, {
        ...env,
        CATALOGUE_IMPORT_ALLOW_REMOTE: "true",
      }),
    ).toMatch(/BOTH/);
  });
  it("refuses a remote host when the live host is not named", () => {
    expect(
      importProblem(NEON, remote, { CATALOGUE_IMPORT_ALLOW_REMOTE: "1" }),
    ).toMatch(/CATALOGUE_PRODUCTION_HOST is not set/);
    expect(
      importProblem(NEON, remote, {
        ...env,
        CATALOGUE_PRODUCTION_HOST: "user:pw@host",
      }),
    ).toMatch(/only a host/);
  });
  it("allows a named non-production remote host (a backup branch)", () => {
    expect(importProblem(NEON, remote, env)).toBeNull();
  });
  it("refuses the live database without the exact approval, even pooled vs direct", () => {
    const live = `postgresql://o:pw@ep-live-name-999999-pooler.eu-central-1.aws.neon.tech/db`;
    for (const approval of [
      null,
      "yes",
      "approve catalogue load",
      `${APPROVAL_PHRASE}.`,
      `${APPROVAL_PHRASE} `,
    ]) {
      expect(
        importProblem(live, { allowRemoteHost: true, approval }, env),
      ).toMatch(/live database/);
    }
    expect(
      importProblem(
        live,
        { allowRemoteHost: true, approval: APPROVAL_PHRASE },
        env,
      ),
    ).toBeNull();
  });
  it("never puts the password or user name in a message", () => {
    const messages = [
      importProblem(NEON, remote, {}),
      importProblem(NEON, remote, { CATALOGUE_IMPORT_ALLOW_REMOTE: "1" }),
      importProblem(
        `postgresql://dbuser9:secretpw@${PROD_HOST}/db`,
        remote,
        env,
      ),
    ].join("\n");
    expect(messages).not.toContain("secretpw");
    expect(messages).not.toContain("dbuser9");
  });
  it("refuses an unreadable address", () => {
    expect(importProblem("not a url", remote, env)).toMatch(
      /does not read as a URL/,
    );
  });
});
