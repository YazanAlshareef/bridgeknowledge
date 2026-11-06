import { describe, expect, it } from "vitest";

import { APPROVAL_PHRASE } from "../../scripts/catalogue-import-guard";
import {
  databaseUrlProblem,
  explainDatabaseFailure,
  hostConflict,
  importerArgs,
  missingMigrations,
  scrubSecrets,
  selectDatabaseUrl,
  validateLoadInputs,
} from "../../scripts/catalogue-load-lib";

const SHA = "0123456789abcdef0123456789abcdef01234567";

const ok = {
  mode: "dry-run-on-backup",
  approval: APPROVAL_PHRASE,
  confirmBackupExists: "no",
  dataRef: SHA,
} as const;

describe("validateLoadInputs", () => {
  it("accepts a dry run on the backup with the exact words", () => {
    expect(validateLoadInputs(ok)).toEqual([]);
  });

  it.each([
    "",
    "yes",
    "approve catalogue load",
    `${APPROVAL_PHRASE}.`,
    ` ${APPROVAL_PHRASE}`,
    `${APPROVAL_PHRASE} `,
  ])("refuses a near-miss approval %j in every mode", (approval) => {
    for (const mode of [
      "dry-run-on-backup",
      "apply-on-backup",
      "apply-on-production",
    ]) {
      expect(
        validateLoadInputs({
          ...ok,
          mode,
          approval,
          confirmBackupExists: "yes",
        }).length,
        `${mode} ${approval}`,
      ).toBeGreaterThan(0);
    }
  });

  it("refuses an unknown mode", () => {
    expect(validateLoadInputs({ ...ok, mode: "apply-everywhere" })[0]).toMatch(
      /mode/,
    );
  });

  it("apply-on-production needs confirm_backup_exists=yes, exactly", () => {
    const prod = { ...ok, mode: "apply-on-production" };
    expect(validateLoadInputs(prod).join(" ")).toMatch(/confirm_backup_exists/);
    expect(
      validateLoadInputs({ ...prod, confirmBackupExists: "Yes" }).length,
    ).toBeGreaterThan(0);
    expect(validateLoadInputs({ ...prod, confirmBackupExists: "yes" })).toEqual(
      [],
    );
  });

  it("the backup modes do not need the backup confirmation", () => {
    expect(validateLoadInputs({ ...ok, mode: "apply-on-backup" })).toEqual([]);
  });

  it.each([
    "-rf",
    "--upload-pack=evil",
    "main",
    "claude/catalogue-validate",
    "v1.2",
    "a2e906e",
    "main; rm -rf /",
    "$(whoami)",
    "",
    SHA.toUpperCase(),
    SHA.slice(1),
    `${SHA}0`,
    `${SHA}\n`,
    `${SHA} `,
  ])(
    "refuses a data_ref that is not a full 40-hex commit SHA: %j",
    (dataRef) => {
      expect(validateLoadInputs({ ...ok, dataRef }).join(" ")).toMatch(
        /data_ref/,
      );
    },
  );

  it("accepts a full lower-case commit SHA", () => {
    expect(validateLoadInputs({ ...ok, dataRef: SHA })).toEqual([]);
  });

  it("reports every problem, not only the first", () => {
    expect(
      validateLoadInputs({
        mode: "nope",
        approval: "x",
        confirmBackupExists: "no",
        dataRef: "-x",
      }).length,
    ).toBeGreaterThanOrEqual(3);
  });
});

describe("importerArgs", () => {
  const file = "/tmp/catalogue/schools.merged.json";
  const words = ["--approval", APPROVAL_PHRASE];

  it("a dry run on the backup has no --apply", () => {
    const args = importerArgs("dry-run-on-backup", file);
    expect(args).not.toContain("--apply");
    expect(args).toEqual(
      expect.arrayContaining([
        "--publish",
        "--archive-demo",
        "--allow-remote-host",
      ]),
    );
  });

  it("apply-on-backup adds --apply to the same command", () => {
    expect(importerArgs("apply-on-backup", file)).toEqual([
      ...importerArgs("dry-run-on-backup", file),
      "--apply",
    ]);
  });

  it("production is ONE command: --apply --publish --archive-demo, never a dry run", () => {
    const args = importerArgs("apply-on-production", file);
    expect(args).toEqual(
      expect.arrayContaining(["--apply", "--publish", "--archive-demo"]),
    );
    expect(args.join(" ")).toContain(words.join(" "));
  });

  it("every mode passes the file, the remote flag and the exact words", () => {
    for (const mode of [
      "dry-run-on-backup",
      "apply-on-backup",
      "apply-on-production",
    ] as const) {
      const args = importerArgs(mode, file);
      expect(args).toContain("--allow-remote-host");
      expect(args.join(" ")).toContain(`--file ${file}`);
      expect(args.join(" ")).toContain(words.join(" "));
    }
  });
});

describe("hostConflict", () => {
  const PROD = "ep-live-name-999999.eu-central-1.aws.neon.tech";
  const BACKUP = "ep-backup-name-111111.eu-central-1.aws.neon.tech";

  it("a backup mode must not point at the live host (pooled or direct)", () => {
    for (const mode of ["dry-run-on-backup", "apply-on-backup"] as const) {
      expect(hostConflict(mode, PROD, PROD)).toMatch(/live database/);
      expect(
        hostConflict(
          mode,
          "ep-live-name-999999-pooler.eu-central-1.aws.neon.tech",
          PROD,
        ),
      ).toMatch(/live database/);
      expect(hostConflict(mode, BACKUP, PROD)).toBeNull();
    }
  });

  it("production mode must point at the live host and nothing else", () => {
    expect(hostConflict("apply-on-production", PROD, PROD)).toBeNull();
    expect(hostConflict("apply-on-production", BACKUP, PROD)).toMatch(
      /not the live database/,
    );
  });

  it("refuses when either host is missing, and never prints a host", () => {
    for (const mode of [
      "dry-run-on-backup",
      "apply-on-backup",
      "apply-on-production",
    ] as const) {
      expect(hostConflict(mode, "", PROD)).toMatch(/not set/);
      expect(hostConflict(mode, BACKUP, "")).toMatch(/not set/);
    }
    const messages = [
      hostConflict("dry-run-on-backup", PROD, PROD),
      hostConflict("apply-on-production", BACKUP, PROD),
    ].join(" ");
    expect(messages).not.toContain("ep-live-name");
    expect(messages).not.toContain("ep-backup-name");
  });
});

describe("scrubSecrets", () => {
  const url =
    "postgresql://dbuser9:s3cr3t-pw@ep-a-1.eu.aws.neon.tech/neondb?sslmode=require";

  it("removes the whole address, the password, the user and the host", () => {
    const text = `connecting ${url}\nuser dbuser9 pw s3cr3t-pw host ep-a-1.eu.aws.neon.tech ok`;
    const out = scrubSecrets(text, [url]);
    for (const secret of [
      url,
      "dbuser9",
      "s3cr3t-pw",
      "ep-a-1.eu.aws.neon.tech",
    ]) {
      expect(out).not.toContain(secret);
    }
    expect(out).toContain("[hidden]");
  });

  it("handles a url-encoded password and several secrets", () => {
    const encoded = "postgresql://u123:p%40ss%21@h.example.com/db";
    const out = scrubSecrets("p@ss! and p%40ss%21 and u123", [encoded, url]);
    expect(out).not.toContain("p@ss!");
    expect(out).not.toContain("p%40ss%21");
    expect(out).not.toContain("u123");
  });

  it("ignores empty and unreadable values and leaves other text alone", () => {
    expect(scrubSecrets("nothing here", ["", "not a url"])).toBe(
      "nothing here",
    );
    expect(scrubSecrets("Applied 20 schools", [url])).toBe(
      "Applied 20 schools",
    );
  });

  it("does not blank out short fragments (a 2-letter user would erase text)", () => {
    const out = scrubSecrets("an Applied note", [
      "postgresql://an:pw@host.example.com/db",
    ]);
    expect(out).toContain("an Applied note");
  });
});

describe("missingMigrations", () => {
  const journal = [
    { idx: 23, tag: "0023_agent_org_control_plane", when: 1000 },
    { idx: 24, tag: "0024_catalogue_provenance", when: 2000 },
    { idx: 25, tag: "0025_enrolment_fee_published", when: 3000 },
  ];

  it("passes when 0024 and 0025 are recorded (as numbers or strings)", () => {
    expect(missingMigrations(journal, [1000, 2000, 3000])).toEqual([]);
    expect(missingMigrations(journal, ["1000", "2000", "3000"])).toEqual([]);
  });

  it("names each missing one", () => {
    expect(missingMigrations(journal, [1000, 2000])).toEqual([
      "0025_enrolment_fee_published",
    ]);
    expect(missingMigrations(journal, [1000])).toEqual([
      "0024_catalogue_provenance",
      "0025_enrolment_fee_published",
    ]);
  });

  it("fails closed when the journal does not list them", () => {
    expect(missingMigrations(journal.slice(0, 1), [1000])).toEqual([
      "0024_catalogue_provenance",
      "0025_enrolment_fee_published",
    ]);
  });
});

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

describe("selectDatabaseUrl", () => {
  const backup = "postgresql://u:p@ep-backup.neon.tech/db";
  const production = "postgresql://u:p@ep-live.neon.tech/db";

  it("production mode uses the production secret, every other mode the backup", () => {
    expect(
      selectDatabaseUrl("apply-on-production", { backup, production }),
    ).toEqual({ url: production });
    expect(
      selectDatabaseUrl("apply-on-backup", { backup, production }),
    ).toEqual({ url: backup });
    expect(
      selectDatabaseUrl("dry-run-on-backup", { backup, production }),
    ).toEqual({ url: backup });
  });

  it("fails, naming no value, when the chosen secret is empty or missing", () => {
    for (const empty of [undefined, "", "   "]) {
      const a = selectDatabaseUrl("apply-on-production", {
        backup,
        production: empty,
      });
      const b = selectDatabaseUrl("dry-run-on-backup", {
        backup: empty,
        production,
      });
      expect(a).toHaveProperty("problem");
      expect(b).toHaveProperty("problem");
    }
  });

  it("an unknown mode selects nothing", () => {
    expect(
      selectDatabaseUrl("apply-everywhere", { backup, production }),
    ).toHaveProperty("problem");
  });
});

describe("explainDatabaseFailure", () => {
  it("tells the owner to use the DIRECT (non-pooled) string for a startup-parameter refusal", () => {
    for (const message of [
      "unsupported startup parameter: default_transaction_read_only",
      'unsupported startup parameter in options: "default_transaction_read_only"',
      "Unsupported Startup Parameter",
    ]) {
      expect(explainDatabaseFailure(message)).toMatch(
        /DIRECT \(non-pooled\) connection string/,
      );
    }
  });

  it("passes any other message through unchanged", () => {
    expect(explainDatabaseFailure("connection refused")).toBe(
      "connection refused",
    );
  });
});
