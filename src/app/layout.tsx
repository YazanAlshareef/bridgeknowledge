import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/ui/site-footer";
import { SiteHeader } from "@/components/ui/site-header";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Bridge Knowledge",
    template: "%s · Bridge Knowledge",
  },
  description:
    "Find, compare and apply to English language schools — and manage the whole journey from first search to first day of class.",
};

// Props are typed explicitly rather than via Next's generated `LayoutProps`,
// so `tsc --noEmit` does not require a prior build to succeed.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // `dir` will become dynamic once Arabic is wired up; see docs/TASKS.md.
    <html lang="en" dir="ltr" className="h-full antialiased">
      <body className="bg-surface text-ink flex min-h-full flex-col">
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
