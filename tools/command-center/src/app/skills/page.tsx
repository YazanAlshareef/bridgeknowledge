import { loadEcosystem } from "@/server/registry";
import { Page, PROV_LABEL } from "@/components/ui";
import { Relations } from "@/components/Relations";
import type { SkillCategory } from "@/lib/types";

export default async function Skills() {
  const { skills, agents, integrations } = await loadEcosystem();
  const cats = [...new Set(skills.map((s) => s.category))].sort() as SkillCategory[];
  const toolSet = [...new Set(agents.flatMap((a) => a.tools))].sort();
  return (
    <Page title="Skills & Tools" sub="Skills come from .claude/skills. Categories are inferred from keywords because skill files do not declare one.">
      {cats.map((c) => (
        <section key={c}><h2>{c}</h2>
          <div className="tbl"><table><tbody>{skills.filter((s) => s.category === c).map((s) => (
            <tr key={s.id} id={s.id}><td style={{ width: 240 }}><b>{s.name}</b></td><td className="muted">{s.description}</td>
              <td className="mono muted">{s.source}</td></tr>))}</tbody></table></div></section>
      ))}
      {skills.length === 0 && <div className="empty">No skills found.</div>}
      <p className="muted">Usage, last-used and which agents use which skill are not recorded anywhere this app can read. Source: {PROV_LABEL["repo-file"]}.</p>
      <h2>Agents and the tools they are allowed</h2>
      <Relations agents={agents.map((a) => ({ id: a.id, tools: a.tools }))} tools={toolSet} mcp={integrations.mcp.map((m) => m.name)} />
    </Page>
  );
}
