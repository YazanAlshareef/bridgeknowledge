import type { ReactNode } from "react";
import type { AdapterStatus, Provenance } from "@/lib/types";

export const PROV_LABEL: Record<Provenance, string> = { "repo-file": "from repo file", git: "from git", snapshot: "from session snapshot", "local-store": "local record" };

export function Stat({ label, value, na }: { label: string; value?: ReactNode; na?: string }) {
  return <div className={`card stat${na ? " na" : ""}`}><span>{label}</span><b>{na ? `Not connected` : value}</b>{na && <span>{na}</span>}</div>;
}
export function Page({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return <><div className="top"><div><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}</div></div>{children}</>;
}
export function Gap({ title, need }: { title: string; need: string }) {
  return <div className="empty"><b>{title}</b><p>{need}</p></div>;
}
export function AdapterList({ adapters }: { adapters: AdapterStatus[] }) {
  return <div className="tbl"><table><thead><tr><th>Source</th><th>State</th><th>Detail</th></tr></thead><tbody>
    {adapters.map((a) => <tr key={a.id}><td>{a.label}</td><td><span className={`pill ${a.state === "connected" ? "ok" : a.state === "empty" ? "warn" : "err"}`}>{a.state === "missing" ? "not connected" : a.state}</span></td><td className="muted">{a.detail}</td></tr>)}
  </tbody></table></div>;
}
export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 90) return `${s}s ago`; if (s < 5400) return `${Math.round(s / 60)}m ago`; if (s < 129600) return `${Math.round(s / 3600)}h ago`; return `${Math.round(s / 86400)}d ago`;
}
