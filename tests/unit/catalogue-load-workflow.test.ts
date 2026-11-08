import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

/**
 * The catalogue-load workflow handles the production database address, so the
 * properties that keep it safe are pinned here: a later edit that widens the
 * trigger, pastes an input into a shell script, hands a secret to a step that
 * does not need it or prints a secret fails a test.
 * (The workflow is never run by the test suite.)
 */

const text = readFileSync(".github/workflows/catalogue-load.yml", "utf8");
const lines = text.split("\n");

/** The lines of every `run:` step body, with their text. */
function runBlocks(): string[][] {
  const blocks: string[][] = [];
  for (let i = 0; i < lines.length; i++) {
    const match = /^(\s*)(?:- )?run:\s*(.*)$/.exec(lines[i]!);
    if (!match) continue;
    const indent = match[1]!.length;
    const block = [match[2]!];
    if (/^[|>]/.test(match[2]!)) {
      for (let j = i + 1; j < lines.length; j++) {
        const line = lines[j]!;
        const lead = line.length - line.trimStart().length;
        if (line.trim() !== "" && lead <= indent) break;
        block.push(line);
      }
    }
    blocks.push(block);
  }
  return blocks;
}

/** The text of a job (from `  name:` to the next job or the end). */
function job(name: string): string {
  const start = lines.findIndex((l) => l === `  ${name}:`);
  expect(start, `job ${name}`).toBeGreaterThan(-1);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^ {2}\S/.test(lines[i]!)) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
}

/** Every step of a job: its name (or `uses`) and its full text. */
function steps(jobText: string): { name: string; body: string }[] {
  const parts = jobText.split(/^ {6}- /m).slice(1);
  return parts.map((body) => ({
    name: /^name: (.*)$/m.exec(body)?.[1] ?? body.split("\n")[0]!,
    body,
  }));
}

const review = job("review");
const load = job("load");
const SECRET_STEPS = [
  "Check the inputs and the target database",
  "Check migrations 0024 and 0025 are recorded",
  "Check migrations 0024 and 0025 on the backup as well",
  "Run the importer",
  "Scrub the importer log",
  "Post-check (read-only)",
];

describe("catalogue-load workflow", () => {
  it("is started by hand only", () => {
    expect(text).toMatch(/^on:\n {2}workflow_dispatch:/m);
    expect(text).not.toMatch(
      /^\s{2}(push|pull_request|pull_request_target|schedule|workflow_run|issue_comment):/m,
    );
  });

  it("both jobs run only on main of this repository; only `load` has the Environment", () => {
    for (const j of [review, load]) {
      expect(j).toMatch(
        /github\.repository == 'YazanAlshareef\/bridgeknowledge'/,
      );
      expect(j).toMatch(/github\.ref == 'refs\/heads\/main'/);
    }
    expect(load).toMatch(/^ {4}environment: catalogue-load$/m);
    expect(review).not.toMatch(/environment:/);
    expect(text.match(/environment:/g)).toHaveLength(1);
  });

  it("has least privilege and never cancels a load half way", () => {
    expect(text).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(text).not.toMatch(/\bwrite\b/);
    expect(text).toMatch(/cancel-in-progress: false/);
  });

  it("has the four inputs the runbook describes, and data_ref has no default", () => {
    for (const input of [
      "mode",
      "data_ref",
      "approval",
      "confirm_backup_exists",
    ]) {
      expect(text).toMatch(new RegExp(`^ {6}${input}:$`, "m"));
    }
    for (const option of [
      "dry-run-on-backup",
      "apply-on-backup",
      "apply-on-production",
    ]) {
      expect(text).toContain(`- ${option}`);
    }
    const dataRef = /^ {6}data_ref:\n((?: {8}.*\n)+)/m.exec(text)![1]!;
    expect(dataRef).not.toMatch(/default:/);
    expect(dataRef).toMatch(/40-character commit SHA/);
  });

  it("never puts an expression inside a script (inputs and secrets arrive through env only)", () => {
    const offenders = runBlocks()
      .flat()
      .filter((line) => line.includes("${{"));
    expect(offenders).toEqual([]);
  });

  describe("secrets reach only the steps that need them", () => {
    it("uses only the three named secrets, and no address is written in the file", () => {
      const used = new Set(
        [...text.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1]),
      );
      expect([...used].sort()).toEqual([
        "CATALOGUE_BACKUP_DATABASE_URL",
        "CATALOGUE_PRODUCTION_DATABASE_URL",
        "CATALOGUE_PRODUCTION_HOST",
      ]);
      expect(text).not.toMatch(/postgres(ql)?:\/\/[^\s$]/);
    });

    it("the review job has no secret at all", () => {
      expect(review).not.toMatch(/secrets\./);
    });

    it("no secret and no database variable at job level (install scripts must not see them)", () => {
      // Job-level env keys are indented 6; step-level keys are indented 10.
      expect(text).not.toMatch(/^ {6}[A-Z_]+: .*secrets\./m);
      expect(text).not.toMatch(/^ {2,8}DATABASE_URL:/m);
      expect(text).not.toMatch(/^ {6}CATALOGUE_IMPORT_ALLOW_REMOTE:/m);
      expect(text).not.toMatch(/^ {6}CATALOGUE_PRODUCTION_HOST:/m);
    });

    it("exactly the six named steps of `load` get a secret", () => {
      const withSecrets = steps(load)
        .filter((s) => /secrets\./.test(s.body))
        .map((s) => s.name);
      expect(withSecrets).toEqual(SECRET_STEPS);
    });

    it("the install step, the data steps and the upload step get no secret", () => {
      for (const s of steps(load)) {
        if (SECRET_STEPS.includes(s.name)) continue;
        expect(s.body, s.name).not.toMatch(/secrets\./);
      }
    });

    it("only the importer step may reach a remote database without the guard's own check", () => {
      expect(text.match(/CATALOGUE_IMPORT_ALLOW_REMOTE/g)).toHaveLength(1);
      const importer = steps(load).find((s) => s.name === "Run the importer")!;
      expect(importer.body).toMatch(/CATALOGUE_IMPORT_ALLOW_REMOTE: "1"/);
    });

    it("the database is chosen by the script, never by an `a && b || c` expression", () => {
      expect(text).not.toMatch(/secrets\.[A-Z_]+\s*(\|\||&&)/);
      expect(text).not.toMatch(/(\|\||&&)\s*secrets\./);
      expect(text).not.toMatch(/\bDATABASE_URL:/);
      expect(text).not.toMatch(/\$\{\{[^}]*inputs\.mode ==[^}]*secrets/);
    });

    it("never echoes or prints a secret or the database address", () => {
      const printing = runBlocks()
        .flat()
        .filter((line) => /\b(echo|printf|cat|env|printenv)\b/.test(line))
        .filter((line) => /DATABASE_URL|PRODUCTION_HOST|secrets/.test(line));
      expect(printing).toEqual([]);
    });
  });

  it("runs the checks in order: inputs, data, approval gate, data again, migrations, importer, scrub, upload, post-check", () => {
    const order = [
      "catalogue-load.ts inputs",
      "git show",
      "environment: catalogue-load",
      "catalogue-load.ts check",
      "catalogue-postcheck.ts --migrations",
      "catalogue-load.ts run",
      "catalogue-load.ts scrub",
      "actions/upload-artifact",
      "catalogue-postcheck.ts --after-apply",
    ].map((needle) => text.indexOf(needle));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("shows the data commit and its sha256 BEFORE the approval gate, and stops if it changes", () => {
    expect(review).toMatch(/sha256: \\`\$sha\\`/);
    expect(review).toMatch(/sha256: \$\{\{ steps\.data\.outputs\.sha256 \}\}/);
    expect(load).toMatch(/^ {4}needs: review$/m);
    expect(load).toMatch(
      /REVIEWED_SHA256: \$\{\{ needs\.review\.outputs\.sha256 \}\}/,
    );
    expect(load).toMatch(/"\$sha" != "\$REVIEWED_SHA256"/);
  });

  it("production also checks the backup's migrations", () => {
    const step = steps(load).find(
      (s) => s.name === "Check migrations 0024 and 0025 on the backup as well",
    )!;
    expect(step.body).toMatch(/inputs\.mode == 'apply-on-production'/);
    expect(step.body).toMatch(/CATALOGUE_TARGET: apply-on-backup/);
  });

  it("scrubs and uploads even when the importer fails, and post-checks only after an apply", () => {
    expect(text).toMatch(/- name: Scrub the importer log\n\s+if: always\(\)/);
    expect(text).toMatch(
      /- name: Upload the scrubbed importer output\n\s+if: always\(\)/,
    );
    expect(text).toMatch(/inputs\.mode != 'dry-run-on-backup'/);
  });

  it("the post-check is told how many schools the file will publish", () => {
    const post = steps(load).find((s) => s.name === "Post-check (read-only)")!;
    expect(post.body).toMatch(
      /CATALOGUE_EXPECTED_PUBLISHED: \$\{\{ steps\.expected\.outputs\.count \}\}/,
    );
  });

  it("uploads only the scrubbed log, never the raw one", () => {
    const upload = text.slice(text.indexOf("actions/upload-artifact"));
    expect(upload).toMatch(/path: \$\{\{ runner\.temp \}\}\/importer\.log\n/);
    expect(upload).not.toContain("importer.raw.log\n          retention");
  });

  it("pins every action to a full 40-character commit SHA, and uses no cache", () => {
    const uses = [...text.matchAll(/uses: (\S+)/g)].map((m) => m[1]!);
    expect(uses.length).toBeGreaterThanOrEqual(7);
    for (const u of uses) expect(u).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/);
    expect(new Set(uses.map((u) => u.split("@")[0])).size).toBe(4);
    expect(text).not.toMatch(/^\s+cache:/m);
  });

  describe("data_ref can change the data file and nothing else", () => {
    const script = () => runBlocks().flat();

    it("each job checks out the reviewed code of main at the dispatched commit, without credentials", () => {
      expect(text.match(/uses: actions\/checkout@/g)).toHaveLength(2);
      const checkouts = text.match(
        /uses: actions\/checkout@[0-9a-f]{40}.*\n\s+with:\n(?:\s+#.*\n)*\s+ref: \$\{\{ github\.sha \}\}\n\s+fetch-depth: 0\n\s+persist-credentials: false/g,
      );
      expect(checkouts).toHaveLength(2);
      expect(text).not.toMatch(/ref: \$\{\{ inputs\./);
    });

    it("never switches the working tree to the data commit", () => {
      const banned =
        /\bgit\s+(checkout|switch|merge(?!-base)|pull|fetch|reset|restore|rebase|cherry-pick|apply|worktree|submodule|clone|read-tree)\b/;
      expect(script().filter((line) => banned.test(line))).toEqual([]);
    });

    it("runs only three git commands, and reads one fixed path from the data commit", () => {
      const git = script()
        .map((line) => line.trim())
        .filter((line) => /(^|[\s`(])git\s/.test(line))
        .map((line) => line.replace(/^.*?(git\s)/, "$1"));
      for (const c of git) {
        expect(c, c).toMatch(
          /^git (cat-file -e "\$\{LOAD_DATA_REF\}\^\{commit\}"|merge-base --is-ancestor "\$LOAD_DATA_REF" HEAD|show "\$LOAD_DATA_REF:data\/catalogue\/schools\.merged\.json")/,
        );
      }
      // Once in each job; no other path can come from the data commit.
      expect(text.match(/git show /g)).toHaveLength(2);
      expect(text.match(/git merge-base --is-ancestor/g)).toHaveLength(2);
    });

    it("caps the size of the file in both jobs", () => {
      expect(text.match(/wc -c/g)).toHaveLength(2);
      expect(text.match(/5242880/g)).toHaveLength(2);
    });

    it("the importer is only ever given the file the load job read", () => {
      expect(text).toMatch(
        /CATALOGUE_FILE: \$\{\{ steps\.data\.outputs\.file \}\}/,
      );
      expect(text).toContain('catalogue-load.ts run "$CATALOGUE_FILE" 2>&1');
    });
  });
});

describe("the runbook sends the owner to Vercel, never to GitHub secrets", () => {
  const runbook = readFileSync("docs/catalogue/LOAD_RUNBOOK.md", "utf8");
  const ownerPath = runbook.slice(
    runbook.indexOf("## How to run it: on Vercel"),
    runbook.indexOf("## 0. Before anything"),
  );

  it("the owner path is the Vercel route, tap by tap, with Production-only variables", () => {
    expect(ownerPath).toMatch(/Environment Variables/);
    expect(ownerPath).toMatch(/CATALOGUE_LOAD_APPROVAL/);
    expect(ownerPath).toMatch(/CATALOGUE_LOAD_SHA256/);
    expect(ownerPath).toMatch(/Production only/);
    expect(ownerPath).toMatch(/Redeploy/);
    expect(ownerPath).toMatch(/delete both variables/i);
    expect(ownerPath).toMatch(/Build Logs/);
  });

  it("the owner path has no GitHub Environment secrets, no database string and no limited role", () => {
    expect(ownerPath).not.toMatch(
      /Environment secrets|catalogue-load Environment/,
    );
    expect(ownerPath).not.toMatch(/CATALOGUE_(BACKUP|PRODUCTION)_DATABASE_URL/);
    expect(ownerPath).not.toMatch(/postgres(ql)?:\/\//);
    expect(ownerPath).not.toMatch(/create role/);
  });

  it("says plainly that the GitHub workflow must not hold production secrets", () => {
    expect(runbook).toMatch(/must not hold production secrets/);
    expect(runbook).toMatch(/Do not add any database secret to GitHub/);
  });

  it("warns that a red deploy after the data step means the data is already live, and how to go back", () => {
    expect(runbook).toMatch(/already live/);
    expect(runbook).toMatch(/Rollback/);
    expect(runbook).toMatch(/before-catalogue-1106/);
  });

  it("labels the developer commands as developers only", () => {
    expect(
      runbook.match(/developers only|Developers and reviewers only/gi)?.length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("the workflow file itself says it is not usable on this plan", () => {
    expect(text).toMatch(/NOT USABLE on a plan without environment protection/);
  });
});
