import Link from "next/link";

import { Container } from "./container";

/**
 * The site's primary navigation.
 *
 * Deliberately plain: a wordmark and the one thing a visitor can currently do.
 * Sign-in is absent because authentication does not exist yet (D-0011 is
 * accepted but unbuilt), and a link to a page that cannot work is worse than
 * no link.
 */
export function SiteHeader() {
  return (
    <header className="border-border-subtle bg-surface-raised border-b">
      <Container className="flex h-14 items-center justify-between gap-4">
        <Link href="/" className="text-ink font-semibold tracking-tight">
          Bridge Knowledge
        </Link>
        <nav aria-label="Primary">
          <Link
            href="/schools"
            className="text-ink-muted hover:text-ink text-sm font-medium"
          >
            Find a school
          </Link>
        </nav>
      </Container>
    </header>
  );
}
