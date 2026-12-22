"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Task } from "@/server/tasks";
import { ago } from "./ui";

export function TaskBoard({ tasks, agents }: { tasks: Task[]; agents: string[] }) {
  const router = useRouter(); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(""); const f = new FormData(e.currentTarget); const form = e.currentTarget;
    const r = await fetch("/api/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: f.get("title"), details: f.get("details"), priority: f.get("priority"), agent: f.get("agent") || null }) });
    setBusy(false); if (!r.ok) { setErr("Could not save: check the title."); return; } form.reset(); router.refresh();
  }
  async function move(id: string, status: "cancelled" | "pending") {
    const r = await fetch(`/api/tasks/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
    if (!r.ok) setErr("That change is not allowed."); else { setErr(""); router.refresh(); }
  }
  return (
    <>
      <form className="card" onSubmit={submit} style={{ maxWidth: 640 }}>
        <label htmlFor="t-title">Title</label><input id="t-title" name="title" required maxLength={200} style={{ width: "100%" }} />
        <label htmlFor="t-details">Details</label><textarea id="t-details" name="details" maxLength={5000} />
        <div className="row"><div><label htmlFor="t-prio">Priority</label><select id="t-prio" name="priority" defaultValue="normal">{["low", "normal", "high", "urgent"].map((p) => <option key={p}>{p}</option>)}</select></div>
          <div><label htmlFor="t-agent">Agent</label><select id="t-agent" name="agent"><option value="">Let the orchestrator choose</option>{agents.map((a) => <option key={a}>{a}</option>)}</select></div></div>
        <p className="muted">No executor is connected yet. A submitted task is stored as pending until a Claude session picks it up.</p>
        <button className="btn primary" disabled={busy}>Submit task</button> {err && <span role="alert" className="pill err">{err}</span>}
      </form>
      <h2>Tasks</h2>
      {tasks.length === 0 ? <div className="empty">No tasks yet.</div> :
        <div className="tbl"><table><thead><tr><th>Title</th><th>Priority</th><th>Agent</th><th>Status</th><th>Created</th><th>History</th><th /></tr></thead><tbody>
          {tasks.map((t) => <tr key={t.id}><td>{t.title}</td><td>{t.priority}</td><td>{t.agent ?? <span className="muted">orchestrator</span>}</td><td><span className="pill">{t.status}</span></td><td className="muted">{ago(t.createdAt)}</td>
            <td className="muted">{t.history.at(-1)?.note}</td>
            <td>{t.status === "pending" || t.status === "queued" ? <button className="btn" onClick={() => move(t.id, "cancelled")}>Cancel</button> : t.status === "failed" || t.status === "cancelled" ? <button className="btn" onClick={() => move(t.id, "pending")}>Retry</button> : null}</td></tr>)}
        </tbody></table></div>}
    </>
  );
}
