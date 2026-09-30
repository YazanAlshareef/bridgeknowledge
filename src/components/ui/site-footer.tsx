import Link from "next/link";
import type { ReactNode } from "react";

import type { Locale } from "@/lib/locale";

import { Container } from "./container";
import { LocaleToggle } from "./locale-toggle";
import { SITE_COPY } from "./site-copy";

/** A footer link: quiet on the band, lit on hover, a 44px target on touch. */
const LINK =
  "text-band-ink hover:text-band-accent ease-standard inline-flex min-h-8 items-center text-sm transition-colors duration-120 pointer-coarse:min-h-11";

/**
 * Global closing chrome, on every page: an ink band.
 *
 * The compliance line lives here, site-wide, so it says the same thing
 * wherever a visitor lands, not in one page's paragraph, where it once sat
 * beside a claim ("accounts and applications are not built yet") that had
 * stopped being true.
 *
 * The band is dark in both colour modes and the focus ring switches to the
 * light `band-accent` by itself (`bg-band`), so nothing here sets a ring.
 * The links are static: a footer that asked who is signed in would cost every
 * page another query for a column of links.
 */
export function SiteFooter({ locale }: { locale: Locale }) {
  const copy = SITE_COPY[locale];

  return (
    <footer className="bg-band text-band-ink">
      <Container className="flex flex-col gap-10 py-12 lg:flex-row lg:justify-between">
        <div className="lg:max-w-sm">
          <p className="text-lg font-semibold tracking-tight rtl:tracking-normal">
            {copy.brand}
          </p>
          <p className="text-band-muted mt-2 text-sm leading-relaxed">
            {copy.footerTagline}
          </p>
        </div>

        <div className="flex flex-wrap gap-x-16 gap-y-8">
          <nav
            aria-label={copy.footerNav}
            className="flex flex-wrap gap-x-16 gap-y-8"
          >
            <FooterColumn title={copy.footerDiscover}>
              <Link href="/schools" className={LINK}>
                {copy.findSchool}
              </Link>
              <Link href="/compare" className={LINK}>
                {copy.savedSchools}
              </Link>
            </FooterColumn>
            <FooterColumn title={copy.footerAccount}>
              <Link href="/login" className={LINK}>
                {copy.signIn}
              </Link>
              <Link href="/register" className={LINK}>
                {copy.createAccount}
              </Link>
            </FooterColumn>
          </nav>

          <FooterColumn title={copy.footerLanguage}>
            <LocaleToggle locale={locale} onBand />
          </FooterColumn>
        </div>
      </Container>

      <div className="border-band-line border-t">
        <Container className="flex flex-col gap-3 py-6 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
          <p className="text-band-muted max-w-3xl text-sm leading-relaxed">
            {copy.footerCompliance}
          </p>
          <p className="text-band-muted shrink-0 text-sm tabular-nums">
            {copy.copyright(new Date().getFullYear())}
          </p>
        </Container>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className="text-eyebrow text-band-muted font-medium uppercase rtl:tracking-normal">
        {title}
      </p>
      <div className="mt-3 flex flex-col items-start gap-1">{children}</div>
    </div>
  );
}
