import type { Metadata } from "next";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/ui/site-footer";
import { SiteHeader } from "@/components/ui/site-header";
import { SkipLink } from "@/components/ui/skip-link";
import { ToastProvider } from "@/components/ui/toast";
import { currentActor } from "@/lib/current-actor";
import { publicEnv } from "@/lib/env";
import { direction } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";

import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-500.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";

import "./globals.css";

export const metadata: Metadata = {
  // Absolute base for Open Graph and canonical URLs, so a shared link
  // previews with this site's own origin rather than a relative path. Falls
  // back to Vercel's deployment URL when NEXT_PUBLIC_APP_URL is unset.
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_APP_URL),
  title: {
    default: "Bridge Knowledge",
    template: "%s · Bridge Knowledge",
  },
  description:
    "Find, compare and apply to English language schools — and manage the whole journey from first search to first day of class.",
};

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
  // Memoised per request: the header and the page ask for the same actor.
  const actor = await currentActor();

  return (
    <html lang={locale} dir={direction(locale)} className="h-full antialiased">
      <body className="bg-paper text-ink flex min-h-full flex-col">
        <ToastProvider locale={locale}>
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
