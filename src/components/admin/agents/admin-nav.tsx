import Link from "next/link";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { MARKETING_COPY } from "../marketing/marketing-copy";
import { PRICING_COPY } from "../pricing/pricing-copy";
import { RUNTIME_COPY } from "../runtime/runtime-copy";
import { CARE_COPY } from "../student-care/care-copy";

import { AGENTS_COPY } from "./agents-copy";
import { NavScroller } from "./nav-scroller";

/**
 * The two administration pages, one click apart. The global header is not
 * changed for this (its links are audited at several widths); an administrator
 * lands here from the address, and from the claims page.
 */
export function AdminNav({
  current,
  locale,
}: {
  current:
    | "claims"
    | "agents"
    | "knowledge"
    | "support"
    | "complaints"
    | "admissions"
    | "runtime"
    | "blockers"
    | "pricing"
    | "student-care"
    | "marketing";
  locale: Locale;
}) {
  const copy = AGENTS_COPY[locale].nav;
  const extra = RUNTIME_COPY[locale].nav;
  // Each section's colour is the department that owns it (a dot, never the only cue).
  const DEPT: Record<typeof current, string> = {
    claims: "bg-dept-operations",
    agents: "bg-dept-engineering",
    knowledge: "bg-dept-support",
    support: "bg-dept-support",
    complaints: "bg-dept-support",
    admissions: "bg-dept-sales",
    runtime: "bg-dept-engineering",
    blockers: "bg-dept-engineering",
    pricing: "bg-dept-finance",
    "student-care": "bg-dept-operations",
    marketing: "bg-dept-marketing",
  };
  const links = [
    { id: "claims", href: "/admin/claims", label: copy.claims },
    { id: "agents", href: "/admin/agents", label: copy.agents },
    { id: "knowledge", href: "/admin/knowledge", label: copy.knowledge },
    { id: "support", href: "/admin/support", label: copy.support },
    {
      id: "complaints",
      href: "/admin/complaints",
      label: copy.complaints,
    },
    { id: "admissions", href: "/admin/admissions", label: copy.admissions },
    { id: "runtime", href: "/admin/runtime", label: extra.runtime },
    { id: "blockers", href: "/admin/blockers", label: extra.blockers },
    { id: "pricing", href: "/admin/pricing", label: PRICING_COPY[locale].nav },
    {
      id: "student-care",
      href: "/admin/student-care",
      label: CARE_COPY[locale].nav,
    },
    {
      id: "marketing",
      href: "/admin/marketing",
      label: MARKETING_COPY[locale].nav,
    },
  ] as const;
  return (
    <nav aria-label={copy.label} className="mb-6">
      <NavScroller className="bg-surface-sunken rounded-card p-1.5">
        {links.map((link) => (
          <li key={link.id} className="shrink-0">
            <Link
              href={link.href}
              aria-current={current === link.id ? "page" : undefined}
              className={cn(
                "rounded-control inline-flex min-h-11 items-center gap-2 border px-3 text-sm font-medium",
                current === link.id
                  ? "border-line bg-surface text-ink shadow-card"
                  : "text-ink-muted hover:bg-surface hover:text-ink border-transparent",
              )}
            >
              <span
                aria-hidden="true"
                className={cn("size-2.5 shrink-0 rounded-full", DEPT[link.id])}
              />
              {link.label}
            </Link>
          </li>
        ))}
      </NavScroller>
    </nav>
  );
}
