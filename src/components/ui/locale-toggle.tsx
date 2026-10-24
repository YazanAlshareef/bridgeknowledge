"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useRef } from "react";

import type { Locale } from "@/lib/locale";
import { localizedAddress } from "@/lib/locale-path";

import { expectLocaleChange } from "./locale-announcer";
import { switchLocale, warmFonts } from "./locale-switch";
import { SITE_COPY } from "./site-copy";

/**
 * Switch between English and Arabic.
 *
 * The two languages have two addresses (D-0057), so a switch is a move to the
 * same page at the other one. A plain form POST, so it works before JavaScript
 * loads: the route sets the cookie and answers with a 303 to this page in the
 * other language. With JavaScript the same happens in place: the new
 * language's fonts are loaded first, the cookie is set, and the router moves to
 * the other address without scrolling, so the scroll position, focus and
 * anything typed are kept, and the address bar, a reload and a copied link all
 * name the new language. Any failure falls back to the form post.
 *
 * The label is written IN the language it switches to ("العربية" on an English
 * page, "English" on an Arabic one), which is how a reader of that language
 * recognises it, and carries its own `lang` so a screen reader pronounces it
 * correctly. The change is then announced in a live region (`LocaleAnnouncer`).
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
        const here = `${path}${search}${hash}`;
        form.returnTo.value = here;

        // Take over only when there is something to do it with; otherwise let
        // the browser post the form.
        if (typeof fetch === "undefined") return;
        event.preventDefault();
        if (switching.current) return;
        switching.current = true;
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
          navigate: () => {
            expectLocaleChange(target);
            // The address first, then a refresh, queued in that order: the
            // router refreshes the address it is ON, and the proxy renders
            // `/ar/...` in Arabic whatever the cookie says. The move alone
            // changes nothing on the page (the route's tree is the same, so
            // the layout, `<html lang>` included, is not asked for again).
            router.replace(localizedAddress(here, target), { scroll: false });
            router.refresh();
          },
          submitForm: () => form.submit(),
          wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        }).finally(() => {
          switching.current = false;
        });
      }}
      onPointerEnter={warm}
      onFocus={warm}
      onTouchStart={warm}
    >
      <input type="hidden" name="locale" value={target} />
      {/* Where the form post returns to when there is no script: the whole
          address, so ?country=gb or ?next=... survive. `useSearchParams` waits
          for the request's query, so the path alone stands in until then. */}
      <Suspense
        fallback={<input type="hidden" name="returnTo" value={pathname} />}
      >
        <ReturnTo />
      </Suspense>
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
            : "border-control-border text-ink hover:bg-surface-sunken") +
          " rounded-control inline-flex min-h-11 min-w-11 items-center justify-center border px-2 text-sm font-medium sm:px-3"
        }
      >
        {copy.switchLanguage}
      </button>
    </form>
  );
}

function ReturnTo() {
  const pathname = usePathname() ?? "/";
  const search = useSearchParams().toString();
  return (
    <input
      type="hidden"
      name="returnTo"
      value={search ? `${pathname}?${search}` : pathname}
    />
  );
}
