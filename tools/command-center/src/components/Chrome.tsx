"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { NAV, type SearchItem } from "@/lib/nav";



export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="side">
      <div className="brand">Command Center<small>AI agent ecosystem</small></div>
      <nav className="nav" aria-label="Main">
        {NAV.map(([href, label]) => (
          <Link key={href} href={href} aria-current={(href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
    </aside>
  );
}

export function TopBar({ items }: { items: SearchItem[] }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState("dark");
  useEffect(() => { const t = localStorage.getItem("cc-theme") ?? "dark"; setTheme(t); document.documentElement.dataset.theme = t; }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, []);
  const toggle = () => { const t = theme === "dark" ? "light" : "dark"; setTheme(t); localStorage.setItem("cc-theme", t); document.documentElement.dataset.theme = t; };
  return (
    <div className="row" style={{ justifyContent: "flex-end", marginBottom: 8 }}>
      <button className="btn" onClick={() => setOpen(true)} aria-label="Search or open command palette">Search · <span className="mono">⌘K</span></button>
      <button className="btn" onClick={toggle} aria-label="Toggle light and dark theme">{theme === "dark" ? "Light" : "Dark"} theme</button>
      {open && <Palette items={items} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Palette({ items, onClose }: { items: SearchItem[]; onClose: () => void }) {
  const [q, setQ] = useState(""); const [i, setI] = useState(0); const router = useRouter();
  const hits = useMemo(() => { const n = q.trim().toLowerCase(); return (n ? items.filter((x) => x.label.toLowerCase().includes(n) || x.kind.includes(n)) : items).slice(0, 12); }, [q, items]);
  const go = (href: string) => { onClose(); router.push(href); };
  return (
    <div className="pal" role="dialog" aria-modal="true" aria-label="Command palette" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div>
        <input autoFocus placeholder="Search pages, agents, skills…" value={q} aria-label="Search" onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(x + 1, hits.length - 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); } else if (e.key === "Enter" && hits[i]) go(hits[i].href); }} />
        {hits.length === 0 && <div className="muted" style={{ padding: 16 }}>No match.</div>}
        {hits.map((h, k) => <a key={h.href + h.label} href={h.href} data-active={k === i} onClick={(e) => { e.preventDefault(); go(h.href); }}><span>{h.label}</span><span className="muted">{h.kind}</span></a>)}
      </div>
    </div>
  );
}
