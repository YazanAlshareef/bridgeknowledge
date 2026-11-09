import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

/**
 * The owner's runbook is a safety document (D-0067): it must send a tired
 * non-coder to Vercel, never to GitHub secrets, describe a leftover variable
 * truthfully, and say what to do after a failed or cancelled build.
 */

const runbook = readFileSync("docs/catalogue/LOAD_RUNBOOK.md", "utf8");
const ownerPath = runbook.slice(
  runbook.indexOf("## How to run it: on Vercel"),
  runbook.indexOf("## 0. Before anything"),
);
const rollback = runbook.slice(
  runbook.indexOf("## 6. Rollback"),
  runbook.indexOf("## The GitHub Actions route is gone"),
);

describe("the owner path is the Vercel route, tap by tap", () => {
  it("names the two variables, Production only, Redeploy and the build log", () => {
    expect(ownerPath).toMatch(/Environment Variables/);
    expect(ownerPath).toMatch(/CATALOGUE_LOAD_APPROVAL/);
    expect(ownerPath).toMatch(/CATALOGUE_LOAD_SHA256/);
    expect(ownerPath).toMatch(/Production only/);
    expect(ownerPath).toMatch(/Redeploy/);
    expect(ownerPath).toMatch(/Build Logs/);
  });

  it("has no GitHub secrets, no database string and no limited role", () => {
    expect(ownerPath).not.toMatch(
      /Environment secrets|catalogue-load Environment/,
    );
    expect(ownerPath).not.toMatch(/CATALOGUE_(BACKUP|PRODUCTION)_DATABASE_URL/);
    expect(ownerPath).not.toMatch(/postgres(ql)?:\/\//);
    expect(ownerPath).not.toMatch(/create role/);
  });

  it("tells the owner to delete both variables as soon as the build finishes, whatever the result, before any rollback", () => {
    expect(ownerPath).toMatch(
      /As soon as the build has finished, whatever the result, and before any rollback step, delete both variables/,
    );
    expect(rollback).toMatch(/First, \*\*delete both Vercel variables\*\*/);
  });
});

describe("a leftover variable is described truthfully (one-shot)", () => {
  it("says a later deploy of the same file skips and cannot undo a rollback or overwrite edits", () => {
    expect(ownerPath).toMatch(/It is one-shot/);
    expect(ownerPath).toMatch(
      /catalogue load skipped \(this exact file is already loaded\)/,
    );
    expect(ownerPath).toMatch(/cannot\*\* publish schools\s+again/);
    expect(ownerPath).toMatch(
      /[*_]changed[*_]\s+data\s+file\s+has\s+a\s+new\s+fingerprint/,
    );
    expect(ownerPath).not.toMatch(/it would print "Changes: \(none\)"/);
  });
});

describe("what to do after a build that did not finish cleanly", () => {
  it("A.5: 'already live' means Rollback and no redeploy; otherwise nothing changed", () => {
    expect(ownerPath).toMatch(/the data is already live/);
    expect(ownerPath).toMatch(/do not redeploy/i);
    expect(ownerPath).toMatch(/Otherwise nothing changed/);
  });

  it("Rollback is written for a failed Vercel build, including the Canceled case", () => {
    expect(rollback).toMatch(/The build said "the data is already live"/);
    expect(rollback).toMatch(/Error with no such sentence/);
    expect(rollback).toMatch(/Canceled/);
    expect(rollback).toMatch(/\/api\/v1\/health/);
    expect(rollback).toMatch(/before-catalogue-1106/);
    expect(rollback).toMatch(/prefer this/i);
    expect(rollback).not.toMatch(/apply-on-production|dry-run-on-backup/);
  });
});

describe("the builder's notes", () => {
  it("compute the fingerprint from the git blob and never build production locally", () => {
    expect(runbook).toMatch(
      /git show <commit>:data\/catalogue\/schools\.merged\.json \| sha256sum/,
    );
    expect(runbook).toMatch(/Never run\s+`vercel build --prod`/);
  });

  it("labels the developer commands as developers only", () => {
    expect(
      runbook.match(/developers only|Developers and reviewers only/gi)?.length,
    ).toBeGreaterThanOrEqual(2);
  });
});

describe("the GitHub Actions route is gone", () => {
  it("the workflow and its scripts no longer exist", () => {
    for (const file of [
      ".github/workflows/catalogue-load.yml",
      "scripts/catalogue-load.ts",
      "scripts/catalogue-target.ts",
      "scripts/catalogue-postcheck.ts",
    ]) {
      expect(existsSync(file), file).toBe(false);
    }
  });

  it("no workflow in the repository references the catalogue secrets", () => {
    const ci = readFileSync(".github/workflows/ci.yml", "utf8");
    expect(ci).not.toMatch(/CATALOGUE_(BACKUP|PRODUCTION)_DATABASE_URL/);
  });

  it("the runbook says not to add any database secret to GitHub, and the owner may delete the empty Environment", () => {
    expect(runbook).toMatch(/Do not add any database secret to GitHub/);
    expect(runbook).toMatch(/may delete it/);
  });
});

describe("the last review round (N1, N3, N4, N5)", () => {
  const flat = runbook.replace(/\s+/g, " ");
  const decisions = readFileSync("docs/DECISIONS.md", "utf8").replace(
    /\s+/g,
    " ",
  );

  it("N1: a new fingerprint re-applies the whole file, and A, B, A is skipped", () => {
    for (const text of [flat, decisions]) {
      expect(text).toMatch(/re-applies the whole file/i);
      expect(text).toMatch(/republished/);
      expect(text).toMatch(/overwritten/);
      expect(text).toMatch(/A, B, A|A, then B, then A/);
    }
  });

  it("N3: production needs the direct address, and the lock message is explained", () => {
    for (const text of [flat, decisions]) {
      expect(text).toMatch(/DATABASE_URL_UNPOOLED/);
      expect(text).toMatch(/Another deploy has held the setup lock/);
    }
  });

  it("N4: a skipped deploy prints the post-check as warnings, never a failure", () => {
    expect(flat).toMatch(/lines that start with `warning:`/);
    expect(decisions).toMatch(/`warning:` lines \(never a failure\)/);
  });

  it("N5: the readiness note no longer asks for a GitHub secret", () => {
    const readiness = readFileSync("docs/MVP_READINESS.md", "utf8");
    expect(readiness).not.toMatch(/GitHub secret and variable/);
    expect(readiness).toMatch(/No GitHub secret or variable is needed/);
  });
});
