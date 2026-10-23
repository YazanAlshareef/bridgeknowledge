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
let expected: Locale | null = null;

/** Called by the switch once the server has accepted the new language. */
export function expectLocaleChange(target: Locale) {
  expected = target;
}

export function LocaleAnnouncer({ locale }: { locale: Locale }) {
  const region = useRef<HTMLDivElement>(null);

  // The DOM is the external system: React renders the region empty and never
  // owns its text, so the words are written here, once the language is there.
  useEffect(() => {
    if (expected !== locale || !region.current) return;
    expected = null;
    region.current.textContent = SITE_COPY[locale].languageChanged;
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
