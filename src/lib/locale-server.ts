import { cookies, headers } from "next/headers";

import { serverEnv } from "@/lib/env";
import type { Locale } from "@/lib/locale";
import {
  LOCALE_COOKIE,
  LOCALE_HEADER,
  localeCookieOptions,
  resolveRequestLocale,
} from "@/server/domain/locale";

/**
 * The locale for the current server render.
 *
 * Lives outside `src/server/**` for the same reason as `current-actor.ts`: it
 * reads `next/headers`. The decision itself is `resolveRequestLocale`, a pure
 * function (the address, then the cookie, then `Accept-Language`, D-0057); the
 * cookie-and-browser half is `resolveLocale`, which the mobile API calls.
 */
export async function currentLocale(): Promise<Locale> {
  const [store, requestHeaders] = await Promise.all([cookies(), headers()]);
  return resolveRequestLocale({
    fromAddress: requestHeaders.get(LOCALE_HEADER),
    cookieValue: store.get(LOCALE_COOKIE)?.value,
    acceptLanguage: requestHeaders.get("accept-language"),
  });
}

/**
 * Remember a language choice in this browser.
 *
 * Called by the language switch, and at sign-in and registration so the
 * account's language follows it to a new browser. One place for the cookie's
 * flags, so the three callers cannot disagree about them.
 */
export async function setLocaleCookie(locale: Locale): Promise<void> {
  const store = await cookies();
  store.set(
    LOCALE_COOKIE,
    locale,
    localeCookieOptions(serverEnv().NODE_ENV === "production"),
  );
}
