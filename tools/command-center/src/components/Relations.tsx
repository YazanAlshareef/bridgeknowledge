/** Agent → tool relationship diagram, drawn from declared `tools` fields only. Agents with no `tools` field inherit all tools and are drawn with a note instead of lines. */
export function Relations({ agents, tools, mcp }: { agents: { id: string; tools: string[] }[]; tools: string[]; mcp: string[] }) {
  const withTools = agents.filter((a) => a.tools.length > 0);
  const inherit = agents.filter((a) => a.tools.length === 0);
  const rowH = 26, h = Math.max(withTools.length, tools.length) * rowH + 20, ax = 170, tx = 520;
  const ay = (i: number) => 18 + i * rowH, ty = (i: number) => 18 + i * rowH;
  return (
    <div className="card" style={{ overflow: "auto" }}>
      <svg role="img" aria-label="Which agents declare which tools" width={700} height={h}>
        {withTools.flatMap((a, i) => a.tools.map((t) => { const j = tools.indexOf(t); return j < 0 ? null :
          <path key={a.id + t} d={`M${ax} ${ay(i)} C ${ax + 150} ${ay(i)}, ${tx - 150} ${ty(j)}, ${tx} ${ty(j)}`} fill="none" stroke="var(--accent)" strokeOpacity=".35" />; }))}
        {withTools.map((a, i) => <text key={a.id} x={ax - 8} y={ay(i) + 4} textAnchor="end" fill="var(--text)" fontSize="12">{a.id}</text>)}
        {tools.map((t, j) => <text key={t} x={tx + 8} y={ty(j) + 4} fill="var(--muted)" fontSize="12">{t}</text>)}
      </svg>
      {inherit.length > 0 && <p className="muted">Inherit all tools (no tools field): {inherit.map((a) => a.id).join(", ")}.</p>}
      {mcp.length > 0 && <p className="muted">MCP servers declared for the project: {mcp.join(", ")}. Which agents may call them is not declared in the files.</p>}
    </div>
  );
}
