import { cookies, headers } from "next/headers";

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
