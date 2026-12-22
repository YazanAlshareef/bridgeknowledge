import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parseFrontmatter } from "@/lib/frontmatter";
import { categorise } from "@/lib/categorise";
import type { SkillDef } from "@/lib/types";

export async function readRepoSkills(repoRoot: string): Promise<SkillDef[]> {
  const dir = path.join(repoRoot, ".claude", "skills");
  let names: string[];
  try { names = (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort(); } catch { return []; }
  const out: SkillDef[] = [];
  for (const n of names) {
    let src: string;
    try { src = await readFile(path.join(dir, n, "SKILL.md"), "utf8"); } catch { continue; }
    const { data } = parseFrontmatter(src);
    const name = data.name || n;
    const description = (data.description ?? "").slice(0, 500);
    out.push({ id: name, name, description, category: categorise(name, description), categoryInferred: true, source: `.claude/skills/${n}/SKILL.md`, provenance: "repo-file" });
  }
  return out;
}
