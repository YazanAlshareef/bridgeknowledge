import Link from "next/link";
import { notFound } from "next/navigation";
import { loadEcosystem } from "@/server/registry";
import { Page, PROV_LABEL, ago } from "@/components/ui";

export default async function AgentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await loadEcosystem();
  const a = e.agents.find((x) => x.id === decodeURIComponent(id));
  if (!a) notFound();
  const tasks = e.tasks.filter((t) => t.agent === a.id);
  const events = e.events.filter((v) => v.actor === a.id);
  return (
    <Page title={a.name} sub={a.description}>
      <div className="grid">
        <div className="card"><span className="muted">Tools</span><p className="mono">{a.tools.join(", ") || "all tools"}</p></div>
        <div className="card"><span className="muted">Model</span><p>{a.model ?? "inherits the session model"}</p></div>
        <div className="card"><span className="muted">Definition</span><p className="mono">{a.source}</p><span className="pill">{PROV_LABEL[a.provenance]}</span></div>
        <div className="card"><span className="muted">Current task</span><p>Unknown: no runtime source</p></div>
      </div>
      <h2>Tasks assigned here</h2>
      {tasks.length === 0 ? <div className="empty">None. <Link href="/tasks">Submit a task</Link> and choose this agent.</div> :
        <div className="tbl"><table><tbody>{tasks.map((t) => <tr key={t.id}><td>{t.title}</td><td><span className="pill">{t.status}</span></td><td className="muted">{ago(t.createdAt)}</td></tr>)}</tbody></table></div>}
      <h2>Execution history</h2>
      {events.length === 0 ? <div className="empty">No recorded executions for this agent. History appears when a session snapshot names it as the actor.</div> :
        <div className="tbl"><table><tbody>{events.map((v) => <tr key={v.id}><td className="muted">{ago(v.at)}</td><td>{v.summary}</td></tr>)}</tbody></table></div>}
      <h2>Controls</h2>
      <p className="muted">Activate, pause, stop and edit-instructions need an executor connection, which does not exist yet, so they are not offered. Instructions are edited in the definition file above.</p>
    </Page>
  );
}
