import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Sidebar, TopBar } from "@/components/Chrome";
import { NAV, type SearchItem } from "@/lib/nav";
import { loadEcosystem } from "@/server/registry";

export const metadata: Metadata = { title: "Command Center", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Root({ children }: { children: ReactNode }) {
  const eco = await loadEcosystem();
  const items: SearchItem[] = [
    ...NAV.map(([href, label]) => ({ href, label, kind: "page" })),
    ...eco.agents.map((a) => ({ href: `/agents/${a.id}`, label: a.name, kind: "agent" })),
    ...eco.skills.map((s) => ({ href: `/skills#${s.id}`, label: s.name, kind: "skill" })),
  ];
  return (
    <html lang="en" data-theme="dark"><body><div className="shell"><Sidebar /><main className="main"><TopBar items={items} />{children}</main></div></body></html>
  );
}
