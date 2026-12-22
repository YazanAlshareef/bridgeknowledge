"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ActivityEvent } from "@/lib/types";
import { ago, PROV_LABEL } from "./ui";

const INTERVAL = 15;
export function ActivityFeed({ initial }: { initial: ActivityEvent[] }) {
  const [events, setEvents] = useState(initial); const [at, setAt] = useState<string | null>(null); const [err, setErr] = useState(false);
  const [actor, setActor] = useState(""); const [kind, setKind] = useState(""); const [status, setStatus] = useState("");
  const refresh = useCallback(async () => {
    try { const r = await fetch("/api/activity", { cache: "no-store" }); if (!r.ok) throw new Error(); const j = await r.json(); setEvents(j.events); setAt(j.refreshedAt); setErr(false); } catch { setErr(true); }
  }, []);
  useEffect(() => { const t = setInterval(refresh, INTERVAL * 1000); return () => clearInterval(t); }, [refresh]);
  const actors = useMemo(() => [...new Set(events.map((e) => e.actor))].sort(), [events]);
  const kinds = useMemo(() => [...new Set(events.map((e) => e.kind))].sort(), [events]);
  const shown = events.filter((e) => (!actor || e.actor === actor) && (!kind || e.kind === kind) && (!status || e.status === status));
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <select aria-label="Filter by agent" value={actor} onChange={(e) => setActor(e.target.value)}><option value="">All actors</option>{actors.map((a) => <option key={a}>{a}</option>)}</select>
        <select aria-label="Filter by event type" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All event types</option>{kinds.map((a) => <option key={a}>{a}</option>)}</select>
        <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{["ok", "info", "warn", "error"].map((a) => <option key={a}>{a}</option>)}</select>
        <button className="btn" onClick={refresh}>Refresh now</button>
        <span className="muted" role="status">Polls every {INTERVAL}s{at ? ` · last ${ago(at)}` : ""}{err ? " · refresh failed" : ""}</span>
      </div>
      {shown.length === 0 ? <div className="empty">No events match.</div> :
        <div className="tbl"><table><thead><tr><th>When</th><th>Type</th><th>Actor</th><th>Event</th><th>Status</th><th>Source</th></tr></thead><tbody>
          {shown.map((e) => <tr key={e.id}><td className="muted" style={{ whiteSpace: "nowrap" }} title={e.at}>{ago(e.at)}</td><td className="mono">{e.kind}</td><td>{e.actor}</td><td>{e.summary}</td>
            <td><span className={`pill ${e.status === "ok" ? "ok" : e.status === "warn" ? "warn" : e.status === "error" ? "err" : ""}`}>{e.status}</span></td><td className="muted">{PROV_LABEL[e.provenance]}</td></tr>)}
        </tbody></table></div>}
    </>
  );
}
