import { loadEcosystem } from "@/server/registry";
import { AdapterList, Page } from "@/components/ui";

export default async function Logs() {
  const e = await loadEcosystem();
  const problems = e.adapters.filter((a) => a.state !== "connected");
  return (
    <Page title="Logs & Errors" sub="Execution logs need an execution source. What this app can report today is its own connection health.">
      <h2>Connection problems</h2>
      <AdapterList adapters={problems.length ? problems : e.adapters} />
      <h2>Rejected snapshots</h2>
      {e.rejected.length === 0 ? <div className="empty">None.</div> :
        <div className="tbl"><table><tbody>{e.rejected.map((r) => <tr key={r.file}><td className="mono">{r.file}</td><td>{r.reason}</td><td className="muted">Fix: match the schema in src/lib/types.ts (snapshotSchema).</td></tr>)}</tbody></table></div>}
      <h2>Error events</h2>
      {e.events.filter((v) => v.status === "error").length === 0 ? <div className="empty">No error events recorded.</div> :
        <div className="tbl"><table><tbody>{e.events.filter((v) => v.status === "error").map((v) => <tr key={v.id}><td>{v.actor}</td><td>{v.summary}</td></tr>)}</tbody></table></div>}
    </Page>
  );
}
