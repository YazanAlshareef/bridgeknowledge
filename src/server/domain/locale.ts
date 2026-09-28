/**
 * Product locales, and how a request picks one. Pure, so it can be unit
 * tested and shared by route handlers, server renders and the mobile API.
 * See docs/DECISIONS.md D-0019.
 */

/** Mirrors `Locale` in `src/lib/locale.ts`, which UI code imports. */
export const LOCALES = ["en", "ar"] as const;
export type ProductLocale = (typeof LOCALES)[number];

/** Cookie holding the visitor's chosen language. Not a secret. */
export const LOCALE_COOKIE = "bk_locale";

/**
 * Picks the locale for a request.
 *
 * An explicit choice (the cookie) always wins. Without one, a browser whose
 * FIRST preference is Arabic gets Arabic: this product's audience is in the
 * Gulf, and opening an Arabic-first browser in English is the wrong default.
 * Everything else gets English, which is the fully translated baseline.
 */
export function resolveLocale(
  cookieValue: string | undefined,
  acceptLanguage: string | null | undefined,
): ProductLocale {
  if (cookieValue === "en" || cookieValue === "ar") return cookieValue;

  const first =
    acceptLanguage?.split(",")[0]?.split(";")[0]?.trim().toLowerCase() ?? "";
  return first === "ar" || first.startsWith("ar-") ? "ar" : "en";
}
