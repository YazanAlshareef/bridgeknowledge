import path from "node:path";
import { config } from "@/server/config";
import { Page } from "@/components/ui";

export default function Settings() {
  const c = config();
  return (
    <Page title="Settings" sub="Read-only. This app does not manage permissions; it cannot bypass them.">
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(320px,1fr))" }}>
        <div className="card"><b>Where it reads</b><p className="mono">repo: …/{path.basename(c.repoRoot)}</p><p className="mono">data: …/{path.basename(c.dataDir)}</p><p className="muted">Set COMMAND_CENTER_REPO_ROOT and COMMAND_CENTER_DATA_DIR to change.</p></div>
        <div className="card"><b>Permissions</b><p className="muted">Agent and tool permissions are defined in .claude/settings.json and each agent file. Edit them there; this app only displays them.</p></div>
        <div className="card"><b>Secrets</b><p className="muted">Environment values, headers and arguments of MCP servers are never read. Text from git and snapshots is scrubbed for credential patterns before display.</p></div>
        <div className="card"><b>Access</b><p className="muted">The server binds to 127.0.0.1 only and has no sign-in. Do not expose it to a network until authentication is added.</p></div>
      </div>
    </Page>
  );
}
