import type { Metadata } from "next";
import type { ReactNode } from "react";
import { preload } from "react-dom";

import { ogLocale } from "@/components/seo/page-metadata";
import { BusyGuard } from "@/components/ui/busy-guard";
import { LocaleAnnouncer } from "@/components/ui/locale-announcer";
import { SiteFooter } from "@/components/ui/site-footer";
import { SiteHeader } from "@/components/ui/site-header";
import { SITE_COPY } from "@/components/ui/site-copy";
import { SkipLink } from "@/components/ui/skip-link";
import { ToastProvider } from "@/components/ui/toast";
import { currentActor } from "@/lib/current-actor";
import { publicEnv } from "@/lib/env";
import { direction } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";

import "./globals.css";

/**
 * The site-wide defaults, in the request's language (D-0057): the brand in the
 * title template, the description, the Open Graph site name and locale. A
 * public page replaces `alternates` and `openGraph` with its own through
 * `pageMetadata`; a private one keeps these.
 */
export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  const copy = SITE_COPY[locale];
  return {
    // Absolute base for Open Graph and canonical URLs, so a shared link
    // previews with this site's own origin rather than a relative path. Falls
    // back to Vercel's deployment URL when NEXT_PUBLIC_APP_URL is unset.
    metadataBase: new URL(publicEnv.NEXT_PUBLIC_APP_URL),
    title: { default: copy.brand, template: `%s · ${copy.brand}` },
    description: copy.siteDescription,
    // Each page's own address, without its query string: a filtered search is
    // one page, not a thousand.
    alternates: { canonical: "./" },
    openGraph: {
      type: "website",
      siteName: copy.brand,
      locale: ogLocale(locale),
      alternateLocale: [ogLocale(locale === "ar" ? "en" : "ar")],
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * The Arabic webfont files, as the build serves them (content-hashed, the same
 * URLs `globals.css`'s @font-face rules point at, so a preload is used and not
 * fetched twice). Arabic pages ask for them before anything else (see below).
 */
// Written out, one literal each: the bundler turns `new URL(literal, import.meta.url)`
// into the served asset, and cannot do it for a template string.
const ARABIC_FONT_FILES = [
  new URL(
    "../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-400-normal.woff2",
    import.meta.url,
  ).href,
  new URL(
    "../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-500-normal.woff2",
    import.meta.url,
  ).href,
  new URL(
    "../../node_modules/@fontsource/ibm-plex-sans-arabic/files/ibm-plex-sans-arabic-arabic-600-normal.woff2",
    import.meta.url,
  ).href,
];

/** The same for the Latin files an English page draws its text in. */
const LATIN_FONT_FILES = [
  new URL(
    "../../node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2",
    import.meta.url,
  ).href,
  new URL(
    "../../node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2",
    import.meta.url,
  ).href,
  new URL(
    "../../node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2",
    import.meta.url,
  ).href,
];

// Props are typed explicitly rather than via Next's generated `LayoutProps`,
// so `tsc --noEmit` does not require a prior build to succeed.
export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Chosen per request (cookie, then Accept-Language) — see D-0019. Every
  // page is translated. A new page that is not yet must mark its own
  // <main lang="en" dir="ltr">, so English text never renders right-aligned
  // inside an Arabic page. Every page's <main> also carries id="main" and
  // tabIndex={-1}: it is what the skip link jumps to.
  const locale = await currentLocale();
  // A page starts fetching its webfont files with the HTML, not when the first
  // text is laid out. Without it the files arrive after the first paint, the
  // headline is drawn in a fallback face (for Arabic, whatever the system has,
  // which no metric adjustment can match everywhere; for Latin, an Arial-metric
  // face that is close but not exact) and then re-breaks into a different
  // number of lines when Plex swaps in, moving the search form a whole line
  // (0.2 layout shift: Arabic at 412 to 424px in the W8 review, English at
  // 376px on the CI runner). The swept widths in homepage.spec.ts keep it so.
  // Arabic pages also draw digits and Latin words in Plex Sans (the Latin family
  // comes first in `--font-sans`), at 400 and 600; the faces are `font-display:
  // optional`, so one that is late would be left out for the whole page.
  const preloads =
    locale === "ar"
      ? [...ARABIC_FONT_FILES, LATIN_FONT_FILES[0], LATIN_FONT_FILES[2]]
      : LATIN_FONT_FILES;
  for (const href of preloads) {
    preload(href, {
      as: "font",
      type: "font/woff2",
      crossOrigin: "anonymous",
    });
  }
  // Memoised per request: the header and the page ask for the same actor.
  const actor = await currentActor();

  return (
    <html lang={locale} dir={direction(locale)} className="h-full antialiased">
      <body className="bg-paper text-ink flex min-h-full flex-col">
        <ToastProvider locale={locale}>
          <BusyGuard />
          <LocaleAnnouncer locale={locale} />
          {/* First in the tab order, before the header. Every page's <main>
              is the target: id="main" and tabIndex={-1}. */}
          <SkipLink locale={locale} />
          <SiteHeader locale={locale} />
          {children}
          <SiteFooter
            locale={locale}
            viewer={{ role: actor.kind === "user" ? actor.role : null }}
          />
        </ToastProvider>
      </body>
    </html>
  );
}
