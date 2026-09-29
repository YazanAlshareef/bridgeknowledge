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
}: {
  locale: Locale;
  className?: string;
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
        className="border-border-subtle text-ink hover:bg-surface-muted rounded-token border px-2.5 py-1 text-sm font-medium"
      >
        {copy.switchLanguage}
      </button>
    </form>
  );
}
