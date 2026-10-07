"use client";

import { usePathname } from "next/navigation";

import type { Locale } from "@/lib/locale";

import { SITE_COPY } from "./site-copy";

/**
 * Switch between English and Arabic.
 *
 * A plain form POST, so it works before JavaScript loads — the route answers
 * with a 303 back to this page, which re-renders in the new language and
 * direction. The only client-side part is reading the current path so the
 * visitor lands back where they were.
 *
 * The label is written IN the language it switches to ("عربي" on an English
 * page), which is how a reader of that language recognises it — and it
 * carries its own `lang` so a screen reader pronounces it correctly.
 */
export function LocaleToggle({
  locale,
  className,
  onBand = false,
}: {
  locale: Locale;
  className?: string;
  /** Drawn for a dark ink band (the footer) instead of for paper. */
  onBand?: boolean;
}) {
  const pathname = usePathname() ?? "/";
  const target: Locale = locale === "ar" ? "en" : "ar";
  const copy = SITE_COPY[locale];

  return (
    <form
      method="post"
      action="/api/v1/preferences/locale"
      className={className}
      // With JavaScript, return to the FULL address: the query holds search
      // filters and the chosen destination, which a switch of language must
      // not throw away. Without it, the path alone is still a safe fallback.
      onSubmit={(event) => {
        const { pathname: path, search, hash } = window.location;
        event.currentTarget.returnTo.value = `${path}${search}${hash}`;
      }}
    >
      <input type="hidden" name="locale" value={target} />
      <input type="hidden" name="returnTo" value={pathname} />
      <button
        type="submit"
        lang={target}
        // A tooltip rather than aria-label: the accessible name stays the
        // visible word, which is what voice-control users say to click it.
        title={copy.switchLanguageAria}
        className={
          // On an English page the word is Arabic. It is drawn in the device's
          // own Arabic face rather than the Plex Arabic webfont: one word is not
          // worth a 45 KB download on every English page.
          (target === "ar" ? "font-system-arabic " : "") +
          (onBand
            ? "border-band-line text-band-ink hover:bg-band-line"
            : "border-line-strong text-ink hover:bg-surface-sunken") +
          " rounded-control ease-standard inline-flex min-h-11 items-center border px-3 text-sm font-medium transition-colors duration-120"
        }
      >
        {copy.switchLanguage}
      </button>
    </form>
  );
}
