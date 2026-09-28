import { cookies } from "next/headers";

import { currentActor } from "@/lib/current-actor";
import { serverEnv } from "@/lib/env";
import { safeReturnPath } from "@/lib/safe-return-path";
import { LOCALE_COOKIE } from "@/server/domain/locale";
import { forbidden } from "@/server/errors";
import {
  isSameOriginRequest,
  jsonOk,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { PreferencesService } from "@/server/services/preferences.service";

export const dynamic = "force-dynamic";

const preferences = new PreferencesService();

/** A year: a language choice is not something to re-ask about monthly. */
const LOCALE_COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;

/**
 * Set the visitor's language.
 *
 * Takes JSON (`{ "locale": "ar" }`, what an app would send) or a plain HTML
 * form post. The form path is what the header toggle uses, so switching
 * language works before JavaScript loads: it answers with a 303 back to the
 * page the visitor was on, and that page re-renders in the new direction.
 */
export const POST = withErrorHandling(async (request: Request) => {
  const isForm = (request.headers.get("content-type") ?? "").includes(
    "application/x-www-form-urlencoded",
  );

  // A form post is exactly what another site's hidden form would send.
  if (isForm && !isSameOriginRequest(request)) {
    throw forbidden("Cross-site request refused.");
  }

  let body: unknown;
  let returnTo = "/";
  if (isForm) {
    const form = await request.formData();
    body = { locale: String(form.get("locale") ?? "") };
    returnTo = safeReturnPath(String(form.get("returnTo") ?? ""));
  } else {
    body = await readJsonBody(request);
  }

  const locale = await preferences.setLocale(await currentActor(), body);

  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, {
    httpOnly: true,
    sameSite: "lax",
    secure: serverEnv().NODE_ENV === "production",
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE_S,
  });

  if (isForm) {
    return new Response(null, {
      status: 303,
      headers: { location: returnTo },
    });
  }
  return jsonOk({ locale });
});
