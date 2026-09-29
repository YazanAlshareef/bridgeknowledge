import Link from "next/link";

import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { anonymousActor } from "@/server/auth/context";
import { DestinationsService } from "@/server/services/destinations.service";

import { Container } from "./container";
import { LocaleToggle } from "./locale-toggle";
import { NavMenus } from "./nav-menus";
import { SignOutButton } from "./sign-out-button";
import { SITE_COPY } from "./site-copy";

const destinationsService = new DestinationsService();

/** `<summary>` styled as a nav item. The marker is hidden in every engine. */
const SUMMARY =
  "text-ink-muted hover:text-ink flex cursor-pointer list-none items-center gap-1 rounded-token px-2 py-1.5 text-sm font-medium group-open:text-ink [&::-webkit-details-marker]:hidden";

/**
 * A dropdown panel. The shadow is deliberate: this is the one kind of element
 * `bridge-design` allows one on — something genuinely floating above the page.
 */
const PANEL =
  "border-border-subtle bg-surface-raised rounded-token-lg absolute top-full z-50 mt-2 border p-5 shadow-lg";

const NAV_LINK = "text-ink-muted hover:text-ink text-sm font-medium";

/**
 * The site's primary navigation.
 *
 * A server component, so it renders the signed-in state and the menus'
 * contents on the first paint. The Destinations and Courses menus come from
 * the live catalogue (`DestinationsService`), so every link in them returns
 * at least one school — the same no-dead-ends rule as the search filters.
 *
 * Menus are native `<details>`: they work with JavaScript off. `NavMenus`
 * layers on click-outside and Escape once it loads.
 */
export async function SiteHeader({ locale }: { locale: Locale }) {
  const [actor, catalogue] = await Promise.all([
    currentActor(),
    destinationsService.list(anonymousActor),
  ]);

  const copy = SITE_COPY[locale];
  const isAr = locale === "ar";
  const signedIn = actor.kind === "user";
  const isSchool = signedIn && actor.role === "school";
  // An administrator's "home" is the claims queue: it is the one thing on
  // the site only they can do, and the dashboard has nothing for them.
  const isAdminUser = signedIn && actor.role === "admin";
  const accountHref = isSchool
    ? "/school"
    : isAdminUser
      ? "/admin/claims"
      : "/dashboard";
  const accountLabel = isSchool
    ? copy.schoolApplications
    : isAdminUser
      ? copy.schoolClaims
      : copy.dashboard;

  const name = (en: string | null, ar: string | null) =>
    (isAr ? (ar ?? en) : (en ?? ar)) ?? "";

  const destinationsMenu = (
    <details className="group relative">
      <summary className={SUMMARY}>
        {copy.destinations}
        <Chevron />
      </summary>
      <div className={`${PANEL} start-0 w-[36rem] max-w-[calc(100vw-2rem)]`}>
        <ul className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          {catalogue.countries.map((country) => (
            <li key={country.code}>
              <Link
                href={`/schools?country=${country.code}`}
                className="text-ink hover:text-primary flex items-baseline justify-between gap-3 font-semibold"
              >
                <span>{name(country.nameEn, country.nameAr)}</span>
                <span className="text-ink-muted text-xs font-normal tabular-nums">
                  {copy.schoolsCount(country.schoolCount)}
                </span>
              </Link>
              <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {country.cities.map((city) => (
                  <li key={city.id}>
                    <Link
                      href={`/schools?country=${country.code}&city=${city.slug}`}
                      className="text-ink-muted hover:text-primary text-sm"
                    >
                      {name(city.nameEn, city.nameAr)}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <Link
          href="/schools"
          className="text-primary border-border-subtle mt-4 block border-t pt-3 text-sm font-medium hover:underline"
        >
          {copy.allDestinations}
        </Link>
      </div>
    </details>
  );

  const coursesMenu = (
    <details className="group relative">
      <summary className={SUMMARY}>
        {copy.courses}
        <Chevron />
      </summary>
      <div className={`${PANEL} start-0 w-64`}>
        <ul className="space-y-1">
          {catalogue.courseTypes.map((type) => (
            <li key={type}>
              <Link
                href={`/schools?courseType=${type}`}
                className="text-ink hover:bg-surface-muted rounded-token -mx-2 block px-2 py-1.5 text-sm"
              >
                {courseTypeLabel(type, isAr)}
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href="/schools"
          className="text-primary border-border-subtle mt-3 block border-t pt-3 text-sm font-medium hover:underline"
        >
          {copy.allCourses}
        </Link>
      </div>
    </details>
  );

  return (
    <header className="border-border-subtle bg-surface-raised sticky top-0 z-40 border-b">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link
          href="/"
          className="text-ink shrink-0 text-lg font-bold tracking-tight"
        >
          {copy.brand}
        </Link>

        {/* Desktop */}
        <nav
          aria-label={copy.primaryNav}
          className="hidden min-w-0 flex-1 items-center justify-between gap-4 lg:flex"
        >
          <NavMenus className="flex items-center gap-1">
            {destinationsMenu}
            {coursesMenu}
            <Link href="/schools" className={`${NAV_LINK} px-2 py-1.5`}>
              {copy.findSchool}
            </Link>
          </NavMenus>

          <div className="flex items-center gap-4">
            <LocaleToggle locale={locale} />
            {signedIn ? (
              <>
                <Link href={accountHref} className={NAV_LINK}>
                  {accountLabel}
                </Link>
                <SignOutButton label={copy.signOut} />
              </>
            ) : (
              <>
                <Link href="/login" className={NAV_LINK}>
                  {copy.signIn}
                </Link>
                <Link
                  href="/register"
                  className="bg-primary text-ink-inverted hover:bg-primary-hover rounded-token px-4 py-2 text-sm font-semibold"
                >
                  {copy.createAccount}
                </Link>
              </>
            )}
          </div>
        </nav>

        {/* Phone and tablet: the same links in one disclosure. */}
        <div className="flex items-center gap-2 lg:hidden">
          <LocaleToggle locale={locale} />
          <NavMenus>
            <details className="group relative">
              <summary
                className={`${SUMMARY} border-border-subtle text-ink border`}
              >
                {copy.menu}
                <Chevron />
              </summary>
              <nav
                aria-label={copy.primaryNav}
                className={`${PANEL} end-0 w-[min(22rem,calc(100vw-2rem))]`}
              >
                <p className="text-ink-muted text-xs font-semibold tracking-wide uppercase">
                  {copy.destinations}
                </p>
                <ul className="mt-2 grid grid-cols-2 gap-1">
                  {catalogue.countries.map((country) => (
                    <li key={country.code}>
                      <Link
                        href={`/schools?country=${country.code}`}
                        className="text-ink hover:bg-surface-muted rounded-token -mx-2 block px-2 py-1.5 text-sm"
                      >
                        {name(country.nameEn, country.nameAr)}
                      </Link>
                    </li>
                  ))}
                </ul>

                <p className="text-ink-muted mt-4 text-xs font-semibold tracking-wide uppercase">
                  {copy.courses}
                </p>
                <ul className="mt-2 space-y-1">
                  {catalogue.courseTypes.map((type) => (
                    <li key={type}>
                      <Link
                        href={`/schools?courseType=${type}`}
                        className="text-ink hover:bg-surface-muted rounded-token -mx-2 block px-2 py-1.5 text-sm"
                      >
                        {courseTypeLabel(type, isAr)}
                      </Link>
                    </li>
                  ))}
                </ul>

                <div className="border-border-subtle mt-4 flex flex-col gap-3 border-t pt-4">
                  <Link href="/schools" className={NAV_LINK}>
                    {copy.findSchool}
                  </Link>
                  {signedIn ? (
                    <>
                      <Link href={accountHref} className={NAV_LINK}>
                        {accountLabel}
                      </Link>
                      <SignOutButton
                        label={copy.signOut}
                        className="text-start"
                      />
                    </>
                  ) : (
                    <>
                      <Link href="/login" className={NAV_LINK}>
                        {copy.signIn}
                      </Link>
                      <Link
                        href="/register"
                        className="bg-primary text-ink-inverted hover:bg-primary-hover rounded-token px-4 py-2 text-center text-sm font-semibold"
                      >
                        {copy.createAccount}
                      </Link>
                    </>
                  )}
                </div>
              </nav>
            </details>
          </NavMenus>
        </div>
      </Container>
    </header>
  );
}

/** A down chevron. Not directional, so it does NOT mirror in RTL. */
function Chevron() {
  return (
    <svg
      aria-hidden="true"
      width="10"
      height="6"
      viewBox="0 0 10 6"
      fill="none"
      className="transition-transform group-open:rotate-180"
    >
      <path
        d="M1 1l4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
