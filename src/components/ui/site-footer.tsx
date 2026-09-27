import Link from "next/link";

import { Container } from "./container";

/**
 * Global closing chrome, on every page.
 *
 * The compliance line used to live only in a homepage paragraph that also
 * claimed "accounts and applications are not built yet" — true when it was
 * written, false since Phase 4. Moving the true part here, site-wide, means
 * it says the same thing everywhere rather than depending on which page a
 * visitor happened to land on.
 */
export function SiteFooter() {
  return (
    <footer className="border-border-subtle bg-surface-raised border-t">
      <Container className="flex flex-col gap-6 py-10 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-ink font-semibold tracking-tight">
            Bridge Knowledge
          </p>
          <p className="text-ink-muted mt-1 max-w-sm text-sm leading-relaxed">
            Compare English language schools, apply, and track the whole journey
            from first search to first day of class.
          </p>
        </div>

        <nav
          aria-label="Footer"
          className="flex gap-x-6 gap-y-2 text-sm font-medium"
        >
          <Link href="/schools" className="text-ink-muted hover:text-ink">
            Find a school
          </Link>
          <Link href="/login" className="text-ink-muted hover:text-ink">
            Sign in
          </Link>
          <Link href="/register" className="text-ink-muted hover:text-ink">
            Create account
          </Link>
        </nav>
      </Container>

      <div className="border-border-subtle border-t">
        <Container className="py-4">
          <p className="text-ink-muted text-sm leading-relaxed">
            Bridge Knowledge is an independent platform, not a government
            authority: it does not grant visas or issue government approvals.
            Accreditations shown against a school are that school&rsquo;s own
            claims, not something we verify.
          </p>
        </Container>
      </div>
    </footer>
  );
}
