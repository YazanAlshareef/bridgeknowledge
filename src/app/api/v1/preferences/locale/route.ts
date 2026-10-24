import { currentActor } from "@/lib/current-actor";
import { setLocaleCookie } from "@/lib/locale-server";
import { localizedAddress } from "@/lib/locale-path";
import { safeReturnPath } from "@/lib/safe-return-path";
import { forbidden } from "@/server/errors";
import {
  isSameOriginRequest,
  jsonOk,
  readCappedText,
  readJsonBody,
  withErrorHandling,
} from "@/server/http/responses";
import { PreferencesService } from "@/server/services/preferences.service";

export const dynamic = "force-dynamic";

const preferences = new PreferencesService();

/**
 * Set the visitor's language.
 *
 * Takes JSON (`{ "locale": "ar" }`, what an app would send) or a plain HTML
 * form post. The form path is what the header toggle uses, so switching
 * language works before JavaScript loads: it answers with a 303 to the page the
 * visitor was on, at the address of the language just chosen.
 */
export const POST = withErrorHandling(async (request: Request) => {
  // Checked for every request, not only form posts: a plain HTML form can
  // also post `enctype="text/plain"` with a body that parses as JSON. A
  // native app sends no Origin and is unaffected.
  if (!isSameOriginRequest(request)) {
    throw forbidden("Cross-site request refused.");
  }

  // The media type exactly, not a substring: "…urlencoded-but-not" is not a
  // form, and `formData()` would throw on it.
  const mediaType = (request.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const isForm = mediaType === "application/x-www-form-urlencoded";

  let body: unknown;
  let returnTo = "/";
  if (isForm) {
    // Read through the capped reader like every other body, then parsed as the
    // form it is. (`request.formData()` has no size limit.)
    const form = new URLSearchParams(await readCappedText(request));
    body = { locale: String(form.get("locale") ?? "") };
    returnTo = safeReturnPath(String(form.get("returnTo") ?? ""));
  } else {
    body = await readJsonBody(request);
  }

  const locale = await preferences.setLocale(await currentActor(), body);

  await setLocaleCookie(locale);

  if (isForm) {
    return new Response(null, {
      status: 303,
      // The same page in the language just chosen (D-0057); a private page,
      // which has one address, comes back unchanged.
      headers: { location: localizedAddress(returnTo, locale) },
    });
  }
  return jsonOk({ locale });
});
