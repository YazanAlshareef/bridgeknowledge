import Link from "next/link";

import type { Locale } from "@/lib/locale";

import { Container } from "./container";
import { SITE_COPY } from "./site-copy";

/**
 * Global closing chrome, on every page.
 *
 * The compliance line lives here, site-wide, so it says the same thing
 * wherever a visitor lands — not in one page's paragraph, where it once sat
 * beside a claim ("accounts and applications are not built yet") that had
 * stopped being true.
 */
export function SiteFooter({ locale }: { locale: Locale }) {
  const copy = SITE_COPY[locale];

  return (
    <footer className="border-border-subtle bg-surface-raised border-t">
      <Container className="flex flex-col gap-6 py-10 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-ink font-semibold tracking-tight">{copy.brand}</p>
          <p className="text-ink-muted mt-1 max-w-sm text-sm leading-relaxed">
            {copy.footerTagline}
          </p>
        </div>

        <nav
          aria-label={copy.footerNav}
          className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium"
        >
          <Link href="/schools" className="text-ink-muted hover:text-ink">
            {copy.findSchool}
          </Link>
          <Link href="/login" className="text-ink-muted hover:text-ink">
            {copy.signIn}
          </Link>
          <Link href="/register" className="text-ink-muted hover:text-ink">
            {copy.createAccount}
          </Link>
        </nav>
      </Container>

      <div className="border-border-subtle border-t">
        <Container className="py-4">
          <p className="text-ink-muted text-sm leading-relaxed">
            {copy.footerCompliance}
          </p>
        </Container>
      </div>
    </footer>
  );
}
