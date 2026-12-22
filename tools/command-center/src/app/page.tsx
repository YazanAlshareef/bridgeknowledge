import Link from "next/link";
import { loadEcosystem } from "@/server/registry";
import { AdapterList, Page, Stat, ago } from "@/components/ui";

export default async function Overview() {
  const e = await loadEcosystem();
  const count = (s: string) => e.tasks.filter((t) => t.status === s).length;
  const real = e.adapters.filter((a) => a.state === "connected").length;
  return (
    <Page title="Overview" sub="Only what this app can actually read. Anything it cannot reach says so.">
      <h2>System</h2>
      <div className="grid">
        <Stat label="Agent definitions" value={e.agents.length} />
        <Stat label="Skills available" value={e.skills.length} />
        <Stat label="Declared MCP servers" value={e.integrations.mcp.length} />
        <Stat label="Data sources connected" value={`${real} / ${e.adapters.length}`} />
        <Stat label="Active / inactive agents" na="No runtime status source" />
        <Stat label="Running workflows" na="No workflow engine" />
        <Stat label="Tasks pending" value={count("pending")} />
        <Stat label="Tasks failed" value={count("failed")} />
        <Stat label="Waiting for approval" value={count("waiting_approval")} />
        <Stat label="Tasks completed" value={count("completed")} />
      </div>
      <h2>Performance</h2>
      <div className="grid">
        <Stat label="Success rate" na="Needs execution history" />
        <Stat label="Average execution time" na="Needs execution history" />
        <Stat label="Token use and cost" na="No usage source" />
        <Stat label="Time saved" na="Not measurable yet" />
      </div>
      <h2>Recent activity</h2>
      {e.events.length === 0 ? <div className="empty">No activity found.</div> :
        <div className="tbl"><table><tbody>{e.events.slice(0, 8).map((ev) => (
          <tr key={ev.id}><td className="muted" style={{ whiteSpace: "nowrap" }}>{ago(ev.at)}</td><td>{ev.summary}</td><td className="muted">{ev.actor}</td></tr>))}
        </tbody></table></div>}
      <p className="muted"><Link href="/activity">All activity →</Link></p>
      <h2>Data sources</h2>
      <AdapterList adapters={e.adapters} />
    </Page>
  );
}
