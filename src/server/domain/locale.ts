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

/**
 * The request header on which the proxy hands the language the ADDRESS chose
 * to the server render (D-0057): `/ar/x` carries `ar`, a language-carrying
 * page without the prefix carries `en`. The proxy always overwrites it, so a
 * client cannot choose a render's language by sending it on a private page.
 */
export const LOCALE_HEADER = "x-bk-locale";

/**
 * The language of a request: the address first, then the visitor's remembered
 * choice, then the browser's. A page whose address carries a language
 * (`/ar/...`, or the same page without the prefix) is that language whatever
 * the cookie says; the private areas have no such address and fall through to
 * `resolveLocale`, which the mobile API calls on its own.
 */
export function resolveRequestLocale(input: {
  fromAddress: string | null | undefined;
  cookieValue: string | undefined;
  acceptLanguage: string | null | undefined;
}): ProductLocale {
  const { fromAddress } = input;
  if (fromAddress === "en" || fromAddress === "ar") return fromAddress;
  return resolveLocale(input.cookieValue, input.acceptLanguage);
}

/** A year: a language choice is not something to re-ask about monthly. */
export const LOCALE_COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;

/** The cookie's flags, in one place for the route handlers and the proxy. */
export function localeCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE_S,
  };
}
