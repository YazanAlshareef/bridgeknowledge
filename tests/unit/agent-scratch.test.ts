import { spawnSync } from "node:child_process";
import {
  existsSync,
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(
  new URL("../../scripts/agent-scratch.sh", import.meta.url),
);
const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");

const run = (args: string[], env: Record<string, string> = {}) =>
  spawnSync("bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", NODE_ENV: "test", ...env },
  });

describe("agent-scratch.sh", () => {
  const made: string[] = [];
  const freshBase = () => {
    const base = mkdtempSync(join(tmpdir(), "bk-scratch-"));
    made.push(base);
    return base;
  };
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });
  const base = freshBase();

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

  it("creates the base and the folder private (mode 700)", () => {
    const parent = freshBase();
    const newBase = join(parent, "not-yet-there");
    const r = run(["private-one", newBase]);
    expect(r.status).toBe(0);
    expect(statSync(newBase).mode & 0o777).toBe(0o700);
    expect(statSync(r.stdout.trim()).mode & 0o777).toBe(0o700);
  });

  it("defaults to ~/.cache/bridgeknowledge/agent-scratch under HOME", () => {
    const home = freshBase();
    const r = run(["by-default"], { HOME: home });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(
      `${home}/.cache/bridgeknowledge/agent-scratch/by-default-${today}\n`,
    );
    expect(statSync(r.stdout.trim()).mode & 0o777).toBe(0o700);
  });

  it("refuses a base that is a symlink, and a label folder that is a symlink", () => {
    const real = freshBase();
    const parent = freshBase();
    symlinkSync(real, join(parent, "linked-base"));
    const viaLink = run(["x", join(parent, "linked-base")]);
    expect(viaLink.status).toBe(2);
    expect(viaLink.stderr).toContain("symlink");

    const goodBase = freshBase();
    symlinkSync(real, join(goodBase, `trap-${today}`));
    const trap = run(["trap", goodBase]);
    expect(trap.status).toBe(2);
    expect(trap.stderr).toContain("symlink");
    expect(existsSync(join(real, "x"))).toBe(false);
  });

  it("never creates a folder directly under /, and refuses / and relative bases", () => {
    const name = `/bk-scratch-must-not-exist-${process.pid}`;
    expect(run(["x", name]).status).toBe(2);
    expect(existsSync(name)).toBe(false);
    expect(run(["x", "/"]).status).toBe(2);
    expect(run(["x", "relative/dir"]).status).toBe(2);
    expect(run(["x"], { HOME: "" }).status).toBe(2);
  });

  it("allows an existing folder you own, such as one made by mkdir", () => {
    const own = freshBase();
    mkdirSync(join(own, "sub"), { mode: 0o755 });
    expect(run(["ok", join(own, "sub")]).status).toBe(0);
  });

  it("refuses a base others can write to without the sticky bit, and leaves its mode alone", () => {
    for (const mode of [0o777, 0o775, 0o757]) {
      const open = freshBase();
      chmodSync(open, mode);
      const r = run(["loose", open]);
      expect(r.status, mode.toString(8)).toBe(2);
      expect(r.stderr).toContain("sticky");
      expect(statSync(open).mode & 0o7777).toBe(mode);
    }
  });

  it("accepts a sticky world-writable base like /tmp and never changes its mode", () => {
    const sticky = freshBase();
    chmodSync(sticky, 0o1777);
    const r = run(["in-sticky", sticky]);
    expect(r.status).toBe(0);
    expect(r.stderr).toBe("");
    expect(statSync(sticky).mode & 0o7777).toBe(0o1777);
    expect(statSync(r.stdout.trim()).mode & 0o777).toBe(0o700);
  });

  it("leaves a readable base (755) alone too", () => {
    const readable = freshBase();
    chmodSync(readable, 0o755);
    expect(run(["in-755", readable]).status).toBe(0);
    expect(statSync(readable).mode & 0o777).toBe(0o755);
  });

  it("tightens an existing label folder with mode 755 too", () => {
    const b = freshBase();
    const first = run(["again", b]).stdout.trim();
    chmodSync(first, 0o755);
    const second = run(["again", b]);
    expect(second.status).toBe(0);
    expect(statSync(first).mode & 0o777).toBe(0o700);
  });
});
