import type { Locale } from "@/lib/locale";

import { SITE_COPY } from "./site-copy";

/**
 * The first focusable element on every page: one Tab from the address bar
 * lands here, and Enter moves focus past the header to `#main`.
 *
 * Invisible until focused. `focus:not-sr-only` alone would put it back in
 * normal flow (`position: static`), so the position is restated for the
 * focused state, above the sticky header (z-40).
 *
 * Every page's `<main>` must carry `id="main"` and `tabIndex={-1}`: the hash
 * jump only moves keyboard focus into an element that can take it.
 */
export function SkipLink({ locale }: { locale: Locale }) {
  return (
    <a
      href="#main"
      className="bg-accent text-accent-ink rounded-control sr-only px-4 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:px-4 focus:py-2"
    >
      {SITE_COPY[locale].skipToContent}
    </a>
  );
}
