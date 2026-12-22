import { loadEcosystem } from "@/server/registry";
import { Page } from "@/components/ui";

export default async function Integrations() {
  const { integrations: i, snapshots } = await loadEcosystem();
  const external = snapshots.flatMap((s) => s.integrations);
  return (
    <Page title="Integrations" sub="Declared in project files. Whether a server is reachable right now is not tested here.">
      <h2>MCP servers (.mcp.json)</h2>
      {i.mcp.length === 0 ? <div className="empty">None declared.</div> :
        <div className="tbl"><table><thead><tr><th>Name</th><th>Transport</th><th>Host or command</th></tr></thead><tbody>{i.mcp.map((m) => <tr key={m.name}><td>{m.name}</td><td>{m.kind}</td><td className="mono">{m.target}</td></tr>)}</tbody></table></div>}
      <h2>Hooks and plugin sources (.claude/settings.json)</h2>
      <div className="card"><p>Hook events: {i.hooks.join(", ") || "none"}</p><p>Marketplaces: {i.marketplaces.join(", ") || "none"}</p></div>
      <h2>Connected apps reported by a session snapshot</h2>
      {external.length === 0 ? <div className="empty">No snapshot reports connected apps. Connectors such as Gmail or Drive are visible only inside Claude sessions, so a session must export them.</div> :
        <div className="tbl"><table><tbody>{external.map((x, k) => <tr key={k}><td>{x.name}</td><td>{x.kind}</td><td><span className={`pill ${x.status === "connected" ? "ok" : "warn"}`}>{x.status}</span></td></tr>)}</tbody></table></div>}
    </Page>
  );
}
