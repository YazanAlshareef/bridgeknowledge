import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

/**
 * The catalogue-load workflow handles the production database address, so the
 * properties that keep it safe are pinned here: a later edit that widens the
 * trigger, pastes an input into a shell script or prints a secret fails a test.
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

describe("catalogue-load workflow", () => {
  it("is started by hand only", () => {
    expect(text).toMatch(/^on:\n {2}workflow_dispatch:/m);
    expect(text).not.toMatch(
      /^\s{2}(push|pull_request|pull_request_target|schedule|workflow_run|issue_comment):/m,
    );
  });

  it("runs only on main of this repository, inside the catalogue-load Environment", () => {
    expect(text).toMatch(
      /github\.repository == 'YazanAlshareef\/bridgeknowledge'/,
    );
    expect(text).toMatch(/github\.ref == 'refs\/heads\/main'/);
    expect(text).toMatch(/^\s+environment: catalogue-load$/m);
  });

  it("has least privilege and never cancels a load half way", () => {
    expect(text).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(text).not.toMatch(/\bwrite\b/);
    expect(text).toMatch(/cancel-in-progress: false/);
  });

  it("has the four inputs the runbook describes", () => {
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
  });

  it("never puts an expression inside a script (inputs and secrets arrive through env only)", () => {
    const offenders = runBlocks()
      .flat()
      .filter((line) => line.includes("${{"));
    expect(offenders).toEqual([]);
  });

  it("uses only the three named secrets", () => {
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

  it("never echoes or prints a secret or the database address", () => {
    const printing = runBlocks()
      .flat()
      .filter((line) => /\b(echo|printf|cat|env|printenv)\b/.test(line))
      .filter((line) => /DATABASE_URL|PRODUCTION_HOST|secrets/.test(line));
    expect(printing).toEqual([]);
  });

  it("runs the checks in order: inputs, data, migrations, importer, scrub, upload, post-check", () => {
    const order = [
      "catalogue-load.ts check",
      "git show FETCH_HEAD",
      "catalogue-postcheck.ts --migrations",
      "catalogue-load.ts run",
      "catalogue-load.ts scrub",
      "actions/upload-artifact",
      "catalogue-postcheck.ts --after-apply",
    ].map((needle) => text.indexOf(needle));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("scrubs and uploads even when the importer fails, and post-checks only after an apply", () => {
    expect(text).toMatch(/- name: Scrub the importer log\n\s+if: always\(\)/);
    expect(text).toMatch(
      /- name: Upload the scrubbed importer output\n\s+if: always\(\)/,
    );
    expect(text).toMatch(/inputs\.mode != 'dry-run-on-backup'/);
  });

  it("uploads only the scrubbed log, never the raw one", () => {
    const upload = text.slice(text.indexOf("actions/upload-artifact"));
    expect(upload).toMatch(/path: \$\{\{ runner\.temp \}\}\/importer\.log\n/);
    expect(upload).not.toContain("importer.raw.log\n          retention");
  });

  it("pins every action to a version", () => {
    const uses = [...text.matchAll(/uses: (\S+)/g)].map((m) => m[1]!);
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) expect(u).toMatch(/@v\d/);
  });
});
