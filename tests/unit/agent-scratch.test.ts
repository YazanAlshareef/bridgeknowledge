import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SCRIPT = new URL("../../scripts/agent-scratch.sh", import.meta.url)
  .pathname;
const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");

const run = (args: string[], env: Record<string, string> = {}) =>
  spawnSync("bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", NODE_ENV: "test", ...env },
  });

describe("agent-scratch.sh", () => {
  const base = mkdtempSync(join(tmpdir(), "bk-scratch-"));

  it("creates and prints <base>/<label>-<date>, and prints nothing else", () => {
    const r = run(["researcher-batch7", base]);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(`${base}/researcher-batch7-${today}\n`);
    expect(r.stderr).toBe("");
    expect(existsSync(`${base}/researcher-batch7-${today}`)).toBe(true);
  });

  it("gives two labels two different folders", () => {
    const a = run(["checker-a", base]).stdout;
    const b = run(["checker-b", base]).stdout;
    expect(a).not.toBe(b);
  });

  it("warns on stderr when the folder already exists, still printing the path", () => {
    run(["shared-label", base]);
    const again = run(["shared-label", base]);
    expect(again.status).toBe(0);
    expect(again.stdout).toBe(`${base}/shared-label-${today}\n`);
    expect(again.stderr).toContain("already exists");
  });

  it("takes the base from AGENT_SCRATCH_BASE when no second argument is given", () => {
    const r = run(["from-env"], { AGENT_SCRATCH_BASE: base });
    expect(r.stdout).toBe(`${base}/from-env-${today}\n`);
  });

  it("cannot be steered out of the base by the label", () => {
    const r = run(["../../etc/evil", base]);
    expect(r.status).toBe(0);
    expect(r.stdout.startsWith(`${base}/`)).toBe(true);
    expect(r.stdout).not.toContain("..");
    expect(r.stdout.slice(base.length + 1)).not.toContain("/");
  });

  it("refuses an empty or unusable label", () => {
    expect(run([]).status).toBe(2);
    expect(run(["", base]).status).toBe(2);
    expect(run(["...", base]).status).toBe(2);
  });
});
