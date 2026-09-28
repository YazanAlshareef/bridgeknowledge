import { cookies, headers } from "next/headers";

import { serverEnv } from "@/lib/env";
import type { Locale } from "@/lib/locale";
import { LOCALE_COOKIE, resolveLocale } from "@/server/domain/locale";

/**
 * The locale for the current server render.
 *
 * Lives outside `src/server/**` for the same reason as `current-actor.ts`: it
 * reads `next/headers`. The decision itself is `resolveLocale`, a pure
 * function, so the mobile API can make exactly the same call.
 */
export async function currentLocale(): Promise<Locale> {
  const [store, requestHeaders] = await Promise.all([cookies(), headers()]);
  return resolveLocale(
    store.get(LOCALE_COOKIE)?.value,
    requestHeaders.get("accept-language"),
  );
}

/** A year: a language choice is not something to re-ask about monthly. */
const LOCALE_COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;

/**
 * Remember a language choice in this browser.
 *
 * Called by the language switch, and at sign-in and registration so the
 * account's language follows it to a new browser. One place for the cookie's
 * flags, so the three callers cannot disagree about them.
 */
export async function setLocaleCookie(locale: Locale): Promise<void> {
  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, {
    httpOnly: true,
    sameSite: "lax",
    secure: serverEnv().NODE_ENV === "production",
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE_S,
  });
}
