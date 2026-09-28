import Link from "next/link";

import type { Locale } from "@/lib/locale";

import { HOME_COPY } from "./home-copy";

/**
 * The closing call to action — Masiratna's "مستقبلك يبدأ من هنا" band and
 * LSI's "Your new language awaits", in the brand colour.
 *
 * Solid primary, not a gradient (`bridge-design` §6). Both links use
 * `ink-inverted` on `primary`, a pair already measured against WCAG AA in
 * both colour schemes by `tests/unit/design-tokens-contrast.test.ts`.
 */
export function ClosingCta({ locale }: { locale: Locale }) {
  const copy = HOME_COPY[locale];

  return (
    <section
      aria-labelledby="cta-heading"
      className="bg-primary rounded-token-lg px-6 py-10 sm:px-10 sm:py-12"
    >
      <h2
        id="cta-heading"
        className="text-ink-inverted text-2xl font-bold tracking-tight sm:text-3xl"
      >
        {copy.ctaTitle}
      </h2>
      <p className="text-ink-inverted mt-3 max-w-xl text-base leading-relaxed">
        {copy.ctaLead}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/register"
          className="bg-surface-raised text-ink hover:bg-surface-muted rounded-token px-5 py-3 text-base font-semibold"
        >
          {copy.ctaPrimary}
        </Link>
        <Link
          href="/schools"
          className="border-ink-inverted text-ink-inverted rounded-token border px-5 py-3 text-base font-semibold hover:underline"
        >
          {copy.ctaSecondary}
        </Link>
      </div>
    </section>
  );
}
