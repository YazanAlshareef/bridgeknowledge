import { describe, expect, it } from "vitest";

import {
  APPROVAL_PHRASE,
  importProblem,
  loadPlanProblem,
  parseArgs,
} from "../../scripts/catalogue-import-guard";

const LOCAL = "postgresql://u:secretpw@127.0.0.1:5432/db";
const NEON =
  "postgresql://dbuser9:secretpw@ep-cool-name-123456-pooler.eu-central-1.aws.neon.tech/neondb";
const PROD_HOST = "ep-live-name-999999.eu-central-1.aws.neon.tech";
const remote = { allowRemoteHost: true, approval: null, apply: false };
const approved = {
  allowRemoteHost: true,
  approval: APPROVAL_PHRASE,
  apply: true,
};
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
  it("reads --min-published (default 10) and refuses a non-number", () => {
    const d = parseArgs([]);
    expect("args" in d && d.args.minPublished).toBe(10);
    const r = parseArgs(["--min-published", "3"]);
    expect("args" in r && r.args.minPublished).toBe(3);
    expect(parseArgs(["--min-published", "many"])).toHaveProperty("problem");
    expect(parseArgs(["--min-published", "-1"])).toHaveProperty("problem");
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
        minPublished: 10,
      },
    });
  });
});

describe("importProblem", () => {
  const dry = { allowRemoteHost: false, approval: null, apply: false };

  it("allows local hosts without ceremony (localhost, 127.0.0.1, ::1)", () => {
    for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
      expect(
        importProblem(`postgresql://u:p@${host}:5432/x`, dry, {}),
        host,
      ).toBeNull();
    }
    expect(importProblem(LOCAL, { ...dry, apply: true }, {})).toBeNull();
  });
  it("does NOT treat the service names postgres and db as local", () => {
    for (const host of ["postgres", "db"]) {
      expect(importProblem(`postgresql://u:p@${host}:5432/x`, dry, {})).toMatch(
        /not a local database/,
      );
    }
  });
  it("refuses a remote host with only the flag, or only the env var", () => {
    expect(
      importProblem(NEON, remote, { CATALOGUE_PRODUCTION_HOST: PROD_HOST }),
    ).toMatch(/BOTH/);
    expect(importProblem(NEON, dry, env)).toMatch(/BOTH/);
    expect(
      importProblem(NEON, remote, {
        ...env,
        CATALOGUE_IMPORT_ALLOW_REMOTE: "true",
      }),
    ).toMatch(/BOTH/);
  });
  it("refuses a remote host when the live host is not named", () => {
    expect(
      importProblem(NEON, approved, { CATALOGUE_IMPORT_ALLOW_REMOTE: "1" }),
    ).toMatch(/CATALOGUE_PRODUCTION_HOST is not set/);
    expect(
      importProblem(NEON, approved, {
        ...env,
        CATALOGUE_PRODUCTION_HOST: "user:pw@host",
      }),
    ).toMatch(/only a host/);
  });
  it("ANY remote host needs the exact approval phrase, live or not (a backup branch too)", () => {
    for (const approval of [
      null,
      "yes",
      "approve catalogue load",
      `${APPROVAL_PHRASE}.`,
      `${APPROVAL_PHRASE} `,
    ]) {
      expect(
        importProblem(NEON, { ...approved, approval }, env),
        String(approval),
      ).toMatch(/APPROVE CATALOGUE LOAD/);
    }
    expect(importProblem(NEON, approved, env)).toBeNull();
    expect(importProblem(NEON, { ...approved, apply: false }, env)).toBeNull();
  });
  it("refuses a dry run on the live database: it takes locks and needs write grants", () => {
    const live = `postgresql://o:pw@ep-live-name-999999-pooler.eu-central-1.aws.neon.tech/db`;
    expect(importProblem(live, { ...approved, apply: false }, env)).toMatch(
      /dry run.*backup branch/i,
    );
  });
  it("allows --apply on the live database with the exact words (pooled vs direct host)", () => {
    const live = `postgresql://o:pw@ep-live-name-999999-pooler.eu-central-1.aws.neon.tech/db`;
    expect(importProblem(live, approved, env)).toBeNull();
    expect(importProblem(live, { ...approved, approval: "yes" }, env)).toMatch(
      /APPROVE CATALOGUE LOAD/,
    );
  });
  it("no refusal prints any part of a remote host (not even a shortened one)", () => {
    const messages = [
      importProblem(NEON, remote, {}),
      importProblem(NEON, remote, { CATALOGUE_IMPORT_ALLOW_REMOTE: "1" }),
      importProblem(NEON, remote, {
        ...env,
        CATALOGUE_PRODUCTION_HOST: "user:pw@host",
      }),
      importProblem(NEON, { ...approved, approval: null }, env),
      importProblem(
        `postgresql://o:pw@${PROD_HOST}/db`,
        { ...approved, apply: false },
        env,
      ),
      importProblem(`${NEON}?host=x`, approved, env),
    ];
    expect(messages.every((m) => m !== null)).toBe(true);
    for (const message of messages) {
      expect(message).toContain("a remote database");
      expect(message).not.toMatch(
        /ep-|cool|live-name|neon\.tech|aws|eu-central|123456|999999|\.tech/i,
      );
    }
  });
  it("never puts the password or user name in a message", () => {
    const messages = [
      importProblem(NEON, remote, {}),
      importProblem(NEON, remote, { CATALOGUE_IMPORT_ALLOW_REMOTE: "1" }),
      importProblem(NEON, { ...approved, approval: null }, env),
      importProblem(
        `postgresql://dbuser9:secretpw@${PROD_HOST}/db`,
        { ...approved, apply: false },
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

  describe("a remote address the driver could read differently from the guard", () => {
    const apply = { ...remote, approval: APPROVAL_PHRASE, apply: true };
    it.each([
      [
        "a trailing dot",
        "postgresql://u:p@ep-live-name-999999.eu-central-1.aws.neon.tech./x",
      ],
      [
        "a list of hosts",
        "postgresql://u:p@ep-backup-1.neon.tech,ep-live-name-999999.eu-central-1.aws.neon.tech/x",
      ],
      ["a host= option", `${NEON}?host=${PROD_HOST}`],
      ["an options= option", `${NEON}?options=-c%20search_path%3Dx`],
    ])("refuses %s, even with every flag and the exact words", (_n, url) => {
      const problem = importProblem(url, apply, env);
      expect(problem).not.toBeNull();
      expect(problem).not.toMatch(/secretpw|u:p@/);
    });
    it("accepts sslmode and channel_binding", () => {
      expect(
        importProblem(
          `${NEON}?sslmode=require&channel_binding=require`,
          apply,
          env,
        ),
      ).toBeNull();
    });
  });

  describe("a run started for the BACKUP copy", () => {
    const apply = { ...remote, approval: APPROVAL_PHRASE, apply: true };
    const prodUrl = `postgresql://u:p@${PROD_HOST}/x`;
    it("refuses the live host with --apply too, and with the pooled name", () => {
      const backupEnv = { ...env, CATALOGUE_IMPORT_TARGET: "backup" };
      expect(importProblem(prodUrl, apply, backupEnv)).toMatch(/BACKUP/);
      expect(
        importProblem(
          prodUrl.replace("-999999.", "-999999-pooler."),
          apply,
          backupEnv,
        ),
      ).toMatch(/BACKUP/);
    });
    it("still allows --apply on the live host when the run is not marked as a backup run", () => {
      expect(importProblem(prodUrl, apply, env)).toBeNull();
    });
    it("lets a backup run use a different host", () => {
      expect(
        importProblem(NEON, apply, {
          ...env,
          CATALOGUE_IMPORT_TARGET: "backup",
        }),
      ).toBeNull();
    });
  });
});

describe("loadPlanProblem", () => {
  const plan = { archiveDemo: true, publish: true, minPublished: 10 };

  it("refuses a file with no ready rows", () => {
    expect(loadPlanProblem({ ...plan, archiveDemo: false }, 0)).toMatch(
      /no ready/i,
    );
  });
  it("refuses --archive-demo unless the same run publishes enough rows", () => {
    expect(loadPlanProblem({ ...plan, publish: false }, 12)).toMatch(
      /--publish/,
    );
    expect(loadPlanProblem(plan, 9)).toMatch(/at least 10/);
    expect(loadPlanProblem(plan, 10)).toBeNull();
    expect(loadPlanProblem({ ...plan, minPublished: 2 }, 2)).toBeNull();
  });
  it("without --archive-demo, a small load is fine", () => {
    expect(loadPlanProblem({ ...plan, archiveDemo: false }, 1)).toBeNull();
  });
});
