"use client";

import { useEffect, useRef } from "react";

import { direction, type Locale } from "@/lib/locale";

import { SITE_COPY } from "./site-copy";

/**
 * The line a screen reader says after the language is switched (D-0057), in
 * the NEW language.
 *
 * One polite live region, mounted once in the root layout and empty until
 * needed: a region that appears together with its text is not reliably read.
 * The toggle (there are several, in the header bar, the desktop bar and the
 * footer, each re-rendered with the page) only says which language it asked
 * for; this region speaks when the page it sits in really is in that language,
 * so the words are never ahead of the screen.
 */
let expected: { locale: Locale; scrollY: number } | null = null;

/**
 * Called by the switch once the server has accepted the new language. The
 * scroll position goes with it: moving to the other address makes the router
 * scroll to a `#fragment` in it, which is not where the reader was.
 */
export function expectLocaleChange(target: Locale, scrollY: number) {
  expected = { locale: target, scrollY };
}

export function LocaleAnnouncer({ locale }: { locale: Locale }) {
  const region = useRef<HTMLDivElement>(null);

  // The DOM is the external system: React renders the region empty and never
  // owns its text, so the words are written here, once the language is there.
  useEffect(() => {
    if (expected?.locale !== locale || !region.current) return;
    const { scrollY } = expected;
    expected = null;
    region.current.textContent = SITE_COPY[locale].languageChanged;
    if (Math.abs(window.scrollY - scrollY) > 1) {
      window.scrollTo({ top: scrollY, behavior: "instant" });
    }
  }, [locale]);

  return (
    <div
      ref={region}
      role="status"
      aria-live="polite"
      lang={locale}
      dir={direction(locale)}
      className="sr-only"
      data-locale-announcer=""
    />
  );
}
