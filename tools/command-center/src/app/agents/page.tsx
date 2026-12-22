import Link from "next/link";
import { loadEcosystem } from "@/server/registry";
import { Page, PROV_LABEL } from "@/components/ui";

export default async function Agents() {
  const { agents, tasks } = await loadEcosystem();
  return (
    <Page title="Agents" sub="Definitions read from .claude/agents. Live status, success rate and run times need an execution source, which is not connected.">
      {agents.length === 0 ? <div className="empty">No agent definitions found.</div> :
        <div className="tbl"><table><thead><tr><th>Agent</th><th>Description</th><th>Tools</th><th>Model</th><th>Tasks assigned</th><th>Status</th></tr></thead><tbody>
          {agents.map((a) => (
            <tr key={a.id}><td><Link href={`/agents/${a.id}`}><b>{a.name}</b></Link></td><td className="muted">{a.description}</td>
              <td className="mono">{a.tools.join(", ") || "all"}</td><td>{a.model ?? "inherit"}</td>
              <td>{tasks.filter((t) => t.agent === a.id).length}</td><td><span className="pill">unknown</span></td></tr>))}
        </tbody></table></div>}
      <p className="muted">Source: {PROV_LABEL["repo-file"]}.</p>
    </Page>
  );
}
