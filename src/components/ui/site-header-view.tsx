import Link from "next/link";

import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import type { Locale } from "@/lib/locale";
import type { UserRole } from "@/server/domain/enums";
import type { DestinationsResult } from "@/server/services/destinations.types";

import { buttonClassName } from "./button";
import { HeaderCta } from "./header-cta";
import { Container } from "./container";
import { Icon } from "./icon";
import { LocaleToggle } from "./locale-toggle";
import { Menu, MenuLink } from "./menu";
import { MobileNav } from "./mobile-nav";
import { SignOutButton } from "./sign-out-button";
import { SITE_COPY } from "./site-copy";
import { accountLink } from "./site-nav";
import { VisuallyHidden } from "./visually-hidden";
import { localizedHref } from "@/lib/locale-path";

export interface SiteHeaderViewProps {
  locale: Locale;
  /**
   * The live catalogue, or null when it could not be read: Destinations and
   * Courses are then plain links to the search rather than menus, and the
   * rest of the header still works.
   */
  catalogue: Pick<DestinationsResult, "countries" | "courseTypes"> | null;
  /** The signed-in user's role, or null for a visitor. */
  role: UserRole | null;
  /**
   * How many schools the user has saved, or null when this visitor cannot
   * save any (anonymous, school and admin accounts): the link is then absent
   * rather than a heart that goes nowhere.
   */
  savedCount: number | null;
  /** Whether the other side has written to the user and they have not read it. */
  hasUnread: boolean;
}

/** A top-level link in the desktop bar. 44px tall on touch, as the menus are. */
const NAV_LINK =
  "text-ink hover:bg-surface-sunken rounded-control inline-flex min-h-11 items-center px-3 text-sm font-medium";

/** A full-width row in the phone menu. 48px: a thumb, not a cursor. */
const ROW =
  "text-ink hover:bg-surface-sunken rounded-control flex min-h-12 items-center justify-between gap-3 px-3 text-base font-medium";

/** A link inside a desktop menu panel that is not a plain row. */
const PANEL_LINK =
  "hover:underline underline-offset-4 inline-flex min-h-8 items-center pointer-coarse:min-h-11";

/** The saved-schools count. Accent on a small pill: a count, not decoration. */
const BADGE =
  "bg-accent text-accent-ink h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs leading-none font-semibold tabular-nums";

const localName = (
  isAr: boolean,
  en: string | null,
  ar: string | null,
): string => (isAr ? (ar ?? en) : (en ?? ar)) ?? "";

/**
 * The site's primary navigation, as a pure function of what it is told.
 *
 * `SiteHeader` (the server component every page mounts) fetches the actor, the
 * catalogue and the two counts, and hands them here; keeping the markup apart
 * from the queries is what lets it be rendered in a unit test.
 *
 * Every link in the Destinations and Courses menus comes from the live
 * catalogue, so each returns at least one school: the same no-dead-ends rule
 * as the search filters.
 *
 * The desktop menus are the `Menu` primitive and the phone menu is
 * `MobileNav`; both are native `<details>`, so navigation works with
 * JavaScript off.
 *
 * The header is a stack of two layers on purpose. The translucent, blurred
 * paper is drawn by its own absolutely positioned child, not by the header:
 * `backdrop-filter` on an element makes it the containing block for any
 * `position: fixed` descendant, which would shrink the phone menu's panel to
 * the 64px of the header.
 */
export function SiteHeaderView({
  locale,
  catalogue,
  role,
  savedCount,
  hasUnread,
}: SiteHeaderViewProps) {
  const copy = SITE_COPY[locale];
  const to = (path: string) => localizedHref(path, locale);
  const isAr = locale === "ar";
  const signedIn = role !== null;

  const { href: accountHref, label: accountLabel } = accountLink(
    role ?? "student",
    copy,
  );

  const saved = savedCount === null ? null : Math.max(0, savedCount);
  const savedText = saved !== null && saved > 99 ? "99+" : String(saved);

  return (
    <header className="sticky top-0 z-40 print:hidden">
      <div
        aria-hidden="true"
        className="bg-paper border-line absolute inset-0 -z-10 border-b"
      />
      <Container className="text-ink flex h-16 items-center gap-1 sm:gap-2 lg:gap-4">
        <Link
          href={to("/")}
          className="text-ink inline-flex min-h-11 min-w-0 items-center text-base font-semibold tracking-tight sm:text-lg lg:shrink-0 rtl:tracking-normal"
        >
          {/* The brand gives way first: with larger text on a narrow phone the
              menu button and the language switch must stay on the screen. */}
          <span className="truncate">{copy.brand}</span>
        </Link>

        {/* Desktop */}
        <nav
          aria-label={copy.primaryNav}
          className="ms-4 hidden min-w-0 items-center gap-1 lg:flex"
        >
          {catalogue ? (
            <>
              <Menu
                trigger={copy.destinations}
                align="start"
                panelClassName="w-xl"
              >
                <div className="p-4">
                  <ul className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                    {catalogue!.countries.map((country) => (
                      <li key={country.code}>
                        <Link
                          href={to(`/schools?country=${country.code}`)}
                          className="text-ink hover:text-accent flex min-h-8 items-baseline justify-between gap-3 font-semibold pointer-coarse:min-h-11 pointer-coarse:items-center"
                        >
                          <span>
                            {localName(isAr, country.nameEn, country.nameAr)}
                          </span>
                          <span className="text-ink-muted text-xs font-normal tabular-nums">
                            {copy.schoolsCount(country.schoolCount)}
                          </span>
                        </Link>
                        <ul className="mt-0.5 flex flex-wrap gap-x-4">
                          {country.cities.map((city) => (
                            <li key={city.id}>
                              <Link
                                href={to(
                                  `/schools?country=${country.code}&city=${city.slug}`,
                                )}
                                className={`text-ink-muted hover:text-ink text-sm ${PANEL_LINK}`}
                              >
                                {localName(isAr, city.nameEn, city.nameAr)}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={to("/schools")}
                    className={`text-accent border-line mt-4 w-full border-t pt-3 text-sm font-medium ${PANEL_LINK}`}
                  >
                    {copy.allDestinations}
                  </Link>
                </div>
              </Menu>

              <Menu trigger={copy.courses} align="start" panelClassName="w-64">
                <ul>
                  {catalogue!.courseTypes.map((type) => (
                    <li key={type}>
                      <MenuLink href={to(`/schools?courseType=${type}`)}>
                        {courseTypeLabel(type, isAr)}
                      </MenuLink>
                    </li>
                  ))}
                </ul>
                <div className="border-line mt-1 border-t pt-1">
                  <MenuLink href={to("/schools")} tone="accent">
                    {copy.allCourses}
                  </MenuLink>
                </div>
              </Menu>
            </>
          ) : (
            <>
              <Link href={to("/schools")} className={NAV_LINK}>
                {copy.destinations}
              </Link>
              <Link href={to("/schools")} className={NAV_LINK}>
                {copy.courses}
              </Link>
            </>
          )}

          <Link href={to("/schools")} className={NAV_LINK}>
            {copy.findSchool}
          </Link>
          <Link href={to("/how-it-works")} className={NAV_LINK}>
            {copy.howItWorks}
          </Link>
        </nav>

        <div className="ms-auto flex shrink-0 items-center gap-1 lg:gap-2">
          {saved !== null && (
            <Link
              href={to("/compare")}
              aria-label={copy.savedAria(saved)}
              // Below 360px there is no room for it beside the language switch
              // and the menu button; the saved schools are a row in the menu.
              // The badge hangs 14px off the heart, so it gets that margin.
              className={`text-ink hover:bg-surface-sunken rounded-control inline-flex min-h-11 min-w-11 items-center justify-center gap-2 px-2.5 text-sm font-medium max-[359px]:hidden ${saved > 0 ? "max-lg:me-3" : ""}`}
            >
              <span className="relative inline-flex">
                <Icon name="heart" />
                {/* Phone: the number rides on the heart, there is no label. */}
                {saved > 0 && (
                  <span
                    aria-hidden="true"
                    className={`${BADGE} ring-paper absolute -end-3.5 -top-2.5 inline-flex ring-2 lg:hidden`}
                  >
                    {savedText}
                  </span>
                )}
              </span>
              <span className="hidden lg:inline">{copy.saved}</span>
              {/* Desktop: the number follows the label. */}
              {saved > 0 && (
                <span
                  aria-hidden="true"
                  className={`${BADGE} -ms-1 hidden lg:inline-flex`}
                >
                  {savedText}
                </span>
              )}
            </Link>
          )}

          <div className="hidden items-center gap-2 lg:flex">
            <LocaleToggle locale={locale} />
            {signedIn ? (
              <Menu
                align="end"
                trigger={
                  <>
                    <span className="relative inline-flex">
                      <Icon name="user" size={18} />
                      {hasUnread && (
                        <span
                          aria-hidden="true"
                          className="bg-accent ring-paper absolute -end-1.5 -top-1 size-2.5 rounded-full ring-2"
                        />
                      )}
                    </span>
                    {copy.account}
                    {hasUnread && (
                      <VisuallyHidden>{copy.newMessages}</VisuallyHidden>
                    )}
                  </>
                }
              >
                <MenuLink href={accountHref}>{accountLabel}</MenuLink>
                <SignOutButton label={copy.signOut} locale={locale} />
              </Menu>
            ) : (
              <>
                <Link href={to("/login")} className={buttonClassName("ghost")}>
                  {copy.signIn}
                </Link>
                <HeaderCta locale={locale}>{copy.createAccount}</HeaderCta>
              </>
            )}
          </div>

          {/* The phone and tablet bar: the language is one tap, not a menu
              away. The desktop bar has its own, below. */}
          <LocaleToggle locale={locale} className="lg:hidden" />

          <MobileNav
            label={hasUnread ? `${copy.menu}, ${copy.newMessages}` : copy.menu}
            indicator={hasUnread}
          >
            <nav
              aria-label={copy.primaryNav}
              className="mx-auto max-w-xl px-4 pt-3 pb-10 sm:px-6"
            >
              <ul>
                <li>
                  <Link href={to("/schools")} className={ROW}>
                    {copy.findSchool}
                    <Icon name="search" className="text-ink-muted" />
                  </Link>
                </li>
                <li>
                  <Link href={to("/how-it-works")} className={ROW}>
                    {copy.howItWorks}
                  </Link>
                </li>
                {saved !== null && (
                  <li>
                    <Link href={to("/compare")} className={ROW}>
                      {copy.savedSchools}
                      <span className="text-ink-muted text-sm tabular-nums">
                        {saved > 0 ? saved : null}
                      </span>
                    </Link>
                  </li>
                )}
              </ul>

              {catalogue && (
                <>
                  <MobileHeading>{copy.destinations}</MobileHeading>
                  <ul>
                    {catalogue.countries.map((country) => (
                      <li key={country.code}>
                        <Link
                          href={to(`/schools?country=${country.code}`)}
                          className={ROW}
                        >
                          {localName(isAr, country.nameEn, country.nameAr)}
                          <span className="text-ink-muted text-sm font-normal tabular-nums">
                            {copy.schoolsCount(country.schoolCount)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>

                  <MobileHeading>{copy.courses}</MobileHeading>
                  <ul>
                    {catalogue.courseTypes.map((type) => (
                      <li key={type}>
                        <Link
                          href={to(`/schools?courseType=${type}`)}
                          className={ROW}
                        >
                          {courseTypeLabel(type, isAr)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <div className="border-line mt-6 border-t pt-6">
                {signedIn ? (
                  <ul>
                    <li>
                      <Link href={accountHref} className={ROW}>
                        {accountLabel}
                        {hasUnread && (
                          <>
                            <span
                              aria-hidden="true"
                              className="bg-accent size-2.5 rounded-full"
                            />
                            <VisuallyHidden>{copy.newMessages}</VisuallyHidden>
                          </>
                        )}
                      </Link>
                    </li>
                    <li>
                      <SignOutButton
                        label={copy.signOut}
                        locale={locale}
                        className={ROW}
                      />
                    </li>
                  </ul>
                ) : (
                  <div className="grid gap-3">
                    <Link
                      href={to("/register")}
                      className={buttonClassName("primary", "w-full")}
                    >
                      {copy.createAccount}
                    </Link>
                    <Link
                      href={to("/login")}
                      className={buttonClassName("secondary", "w-full")}
                    >
                      {copy.signIn}
                    </Link>
                  </div>
                )}
              </div>
            </nav>
          </MobileNav>
        </div>
      </Container>
    </header>
  );
}

function MobileHeading({ children }: { children: string }) {
  return (
    <p className="text-eyebrow text-ink-muted mt-6 mb-1 px-3 font-medium uppercase rtl:tracking-normal">
      {children}
    </p>
  );
}
