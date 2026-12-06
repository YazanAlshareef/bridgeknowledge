"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { PRESSABLE } from "./button";
import { switchLocale, warmFonts } from "./locale-switch";
import { SITE_COPY } from "./site-copy";

/**
 * Switch between English and Arabic.
 *
 * A plain form POST, so it works before JavaScript loads — the route answers
 * with a 303 back to this page, which re-renders in the new language and
 * direction. With JavaScript it does the same without a reload: the new
 * language's fonts are loaded first, then the page is refreshed in place, so
 * the scroll position is kept and the first view is already in the right face
 * (`locale-switch.ts`). Any failure falls back to the form post.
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
  const router = useRouter();
  const target: Locale = locale === "ar" ? "en" : "ar";
  const copy = SITE_COPY[locale];
  const switching = useRef(false);
  // The same fact as `switching`, for the button to show: the tap was heard
  // while the fonts and the server answer (up to a second) are on their way.
  const [busy, setBusy] = useState(false);
  const warmed = useRef(false);

  // Ask for the other language's fonts as soon as the visitor shows interest,
  // so by the click they are usually already here.
  const warm = () => {
    if (warmed.current) return;
    warmed.current = true;
    void warmFonts(target, document.fonts);
  };

  return (
    <form
      method="post"
      action="/api/v1/preferences/locale"
      className={className}
      // With JavaScript, return to the FULL address: the query holds search
      // filters and the chosen destination, which a switch of language must
      // not throw away. Without it, the path alone is still a safe fallback.
      onSubmit={(event) => {
        const form = event.currentTarget;
        const { pathname: path, search, hash } = window.location;
        form.returnTo.value = `${path}${search}${hash}`;

        // Take over only when there is something to do it with; otherwise let
        // the browser post the form.
        if (typeof fetch === "undefined") return;
        event.preventDefault();
        if (switching.current) return;
        switching.current = true;
        setBusy(true);
        void switchLocale(target, {
          fonts: document.fonts,
          post: async (next) => {
            const response = await fetch("/api/v1/preferences/locale", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ locale: next }),
            });
            return response.ok;
          },
          refresh: () => router.refresh(),
          submitForm: () => form.submit(),
          wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        }).finally(() => {
          switching.current = false;
          setBusy(false);
        });
      }}
      onPointerEnter={warm}
      onFocus={warm}
      onTouchStart={warm}
    >
      <input type="hidden" name="locale" value={target} />
      <input type="hidden" name="returnTo" value={pathname} />
      <button
        type="submit"
        lang={target}
        // A tooltip rather than aria-label: the accessible name stays the
        // visible word, which is what voice-control users say to click it.
        title={copy.switchLanguageAria}
        // The base rule gives a busy control the `progress` cursor, and
        // BusyGuard ignores a second tap; neither needs `disabled`, which
        // would drop keyboard focus.
        aria-busy={busy || undefined}
        className={cn(
          // On an English page the word is Arabic. It is drawn in the device's
          // own Arabic face rather than the Plex Arabic webfont: one word is not
          // worth a 45 KB download on every English page.
          target === "ar" && "font-system-arabic",
          onBand
            ? "border-band-line text-band-ink hover:bg-band-line"
            : "border-line-strong text-ink hover:bg-surface-sunken",
          "rounded-control inline-flex min-h-11 items-center border px-3 text-sm font-medium",
          PRESSABLE,
        )}
      >
        {copy.switchLanguage}
      </button>
    </form>
  );
}
