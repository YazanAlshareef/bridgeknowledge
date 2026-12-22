import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parseFrontmatter } from "@/lib/frontmatter";
import type { AgentDef } from "@/lib/types";

export async function readRepoAgents(repoRoot: string): Promise<AgentDef[]> {
  const dir = path.join(repoRoot, ".claude", "agents");
  let files: string[];
  try { files = (await readdir(dir)).filter((f) => f.endsWith(".md")).sort(); } catch { return []; }
  const out: AgentDef[] = [];
  for (const f of files) {
    const { data } = parseFrontmatter(await readFile(path.join(dir, f), "utf8"));
    const id = data.name || f.replace(/\.md$/, "");
    out.push({
      id,
      name: id,
      description: (data.description ?? "").replace(/\\n/g, " ").replace(/<example>[\s\S]*$/, "").trim().slice(0, 400),
      tools: (data.tools ?? "").split(",").map((t) => t.trim()).filter(Boolean),
      model: data.model || null,
      source: `.claude/agents/${f}`,
      provenance: "repo-file",
    });
  }
  return out;
}
