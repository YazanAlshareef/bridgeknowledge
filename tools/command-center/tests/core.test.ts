import { describe, expect, it } from "vitest";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { redact } from "@/lib/redact";
import { parseFrontmatter } from "@/lib/frontmatter";
import { categorise } from "@/lib/categorise";
import { createTask, listTasks, transitionTask, taskInput } from "@/server/tasks";
import { readRepoAgents } from "@/server/adapters/repo-agents";
import { readRepoSkills } from "@/server/adapters/repo-skills";
import { readSnapshots, snapshotEvents } from "@/server/adapters/snapshot";
import { readIntegrations } from "@/server/adapters/integrations";

const tmp = () => mkdtemp(path.join(tmpdir(), "cc-"));

describe("redact", () => {
  it("removes common credential shapes", () => {
    const s = "key sk-abcdefghijklmnop1234 and ghp_abcdefghijklmnopqrstuv and postgres://u:hunter2@db/x and token=abc123456 and Bearer abcdefghijklmnopqrstu";
    const r = redact(s);
    for (const bad of ["sk-abcdefghijklmnop1234", "ghp_abcdefghijklmnopqrstuv", "hunter2", "abc123456", "abcdefghijklmnopqrstu"]) expect(r).not.toContain(bad);
  });
  it("leaves ordinary text alone", () => expect(redact("Fix header spacing")).toBe("Fix header spacing"));
});

describe("frontmatter and categories", () => {
  it("parses quoted and plain values", () => {
    const { data } = parseFrontmatter('---\nname: x\ndescription: "A \\"b\\" c"\ntools: Read, Grep\n---\nbody');
    expect(data).toEqual({ name: "x", description: 'A "b" c', tools: "Read, Grep" });
  });
  it("returns empty data without front matter", () => expect(parseFrontmatter("hello").data).toEqual({}));
  it("categorises by keyword and falls back to Other", () => {
    expect(categorise("postgres-best-practices", "queries")).toBe("Backend development");
    expect(categorise("zzz", "nothing relevant")).toBe("Other");
  });
});

describe("tasks", () => {
  it("creates pending tasks with honest history, and rejects invalid input", async () => {
    const dir = await tmp();
    expect(taskInput.safeParse({ title: "  " }).success).toBe(false);
    const t = await createTask(dir, taskInput.parse({ title: "Do it" }));
    expect(t.status).toBe("pending"); expect(t.agent).toBeNull(); expect(t.history[0].note).toMatch(/No executor/);
    expect((await listTasks(dir)).length).toBe(1);
  });
  it("only allows cancel from pending and retry from failed/cancelled", async () => {
    const dir = await tmp(); const t = await createTask(dir, taskInput.parse({ title: "x" }));
    expect(await transitionTask(dir, t.id, "completed")).toBe("not_allowed");
    expect(await transitionTask(dir, "nope", "cancelled")).toBe("not_found");
    expect((await transitionTask(dir, t.id, "cancelled") as { status: string }).status).toBe("cancelled");
    expect((await transitionTask(dir, t.id, "pending") as { status: string }).status).toBe("pending");
  });
});

describe("adapters", () => {
  it("reads agents and skills from a repo layout, and tolerates absence", async () => {
    const root = await tmp();
    expect(await readRepoAgents(root)).toEqual([]); expect(await readRepoSkills(root)).toEqual([]);
    await mkdir(path.join(root, ".claude/agents"), { recursive: true });
    await mkdir(path.join(root, ".claude/skills/s1"), { recursive: true });
    await writeFile(path.join(root, ".claude/agents/a.md"), "---\nname: a\ndescription: does things\ntools: Read, Bash\nmodel: sonnet\n---\n");
    await writeFile(path.join(root, ".claude/skills/s1/SKILL.md"), "---\nname: s1\ndescription: React components\n---\n");
    const [a] = await readRepoAgents(root); const [s] = await readRepoSkills(root);
    expect(a).toMatchObject({ id: "a", tools: ["Read", "Bash"], model: "sonnet", provenance: "repo-file" });
    expect(s).toMatchObject({ category: "Frontend development", categoryInferred: true });
  });
  it("rejects invalid snapshots and redacts event text", async () => {
    const dir = await tmp(); await mkdir(path.join(dir, "snapshots"));
    await writeFile(path.join(dir, "snapshots/bad.json"), '{"nope":1}');
    await writeFile(path.join(dir, "snapshots/ok.json"), JSON.stringify({ generatedAt: "2026-12-22T00:00:00Z", source: "test", events: [{ at: "2026-12-22T00:00:00Z", kind: "k", actor: "a", summary: "used token=supersecret99" }] }));
    const r = await readSnapshots(dir);
    expect(r.snapshots.length).toBe(1); expect(r.rejected.map((x) => x.file)).toEqual(["bad.json"]);
    expect(snapshotEvents(r.snapshots)[0].summary).not.toContain("supersecret99");
  });
  it("reads MCP servers without surfacing env, headers or args", async () => {
    const root = await tmp();
    await writeFile(path.join(root, ".mcp.json"), JSON.stringify({ mcpServers: { a: { type: "http", url: "https://x.example/mcp?k=1", headers: { Authorization: "Bearer zzz" } }, b: { command: "npx", args: ["--token", "t"], env: { K: "v" } } } }));
    const r = await readIntegrations(root);
    expect(JSON.stringify(r)).not.toMatch(/zzz|"t"|"v"|k=1/);
    expect(r.mcp.map((m) => m.name)).toEqual(["a", "b"]);
  });
});
