import Link from "next/link";
import type { ReactNode } from "react";

import type { Locale } from "@/lib/locale";
import type { UserRole } from "@/server/domain/enums";
import { canKeepShortlist } from "@/server/domain/shortlist";

import { Container } from "./container";
import { LocaleToggle } from "./locale-toggle";
import { SITE_COPY } from "./site-copy";
import { accountLink } from "./site-nav";
import { localizedHref } from "@/lib/locale-path";

/** A footer link: quiet on the band, lit on hover, a 44px target on touch. */
const LINK =
  "text-band-ink hover:text-band-accent inline-flex min-h-8 items-center text-sm pointer-coarse:min-h-11";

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
 *
 * The footer is told who is looking (the layout already has the request's
 * actor, so it costs no query) and does not offer a link that goes nowhere
 * for them: no Sign in or Create account once signed in (`/login` would only
 * bounce them to the dashboard), and no Saved schools for the accounts that
 * keep none, which is also why the header hides it.
 */
export interface SiteFooterViewer {
  /** The signed-in user's role, or null for a visitor. */
  role: UserRole | null;
}

export function SiteFooter({
  locale,
  viewer,
}: {
  locale: Locale;
  viewer: SiteFooterViewer;
}) {
  const copy = SITE_COPY[locale];
  const to = (path: string) => localizedHref(path, locale);
  const { role } = viewer;
  const account = role ? accountLink(role, copy) : null;

  return (
    <footer className="bg-band text-band-ink print:hidden">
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
              <Link href={to("/schools")} className={LINK}>
                {copy.findSchool}
              </Link>
              <Link href={to("/how-it-works")} className={LINK}>
                {copy.howItWorks}
              </Link>
              {(role === null || canKeepShortlist(role)) && (
                <Link href={to("/compare")} className={LINK}>
                  {copy.savedSchools}
                </Link>
              )}
            </FooterColumn>
            <FooterColumn title={copy.footerHelp}>
              <Link href={to("/support")} className={LINK}>
                {copy.helpSupport}
              </Link>
              <Link href={to("/visa")} className={LINK}>
                {copy.helpVisa}
              </Link>
              <Link href={to("/advisor")} className={LINK}>
                {copy.helpAdvisor}
              </Link>
              <Link href={to("/complaints")} className={LINK}>
                {copy.helpComplaint}
              </Link>
            </FooterColumn>
            <FooterColumn title={copy.footerAccount}>
              {account ? (
                <>
                  <Link href={account.href} className={LINK}>
                    {account.label}
                  </Link>
                  <Link href={to("/account/privacy")} className={LINK}>
                    {copy.privacyRequests}
                  </Link>
                </>
              ) : (
                <>
                  <Link href={to("/login")} className={LINK}>
                    {copy.signIn}
                  </Link>
                  <Link href={to("/register")} className={LINK}>
                    {copy.createAccount}
                  </Link>
                </>
              )}
            </FooterColumn>
            <FooterColumn title={copy.footerLegal}>
              <Link href={to("/privacy")} className={LINK}>
                {copy.privacyNotice}
              </Link>
              <Link href={to("/terms")} className={LINK}>
                {copy.termsOfUse}
              </Link>
              <Link href={to("/cookies")} className={LINK}>
                {copy.cookieNotice}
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
