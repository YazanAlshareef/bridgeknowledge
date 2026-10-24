import { NextResponse, type NextRequest } from "next/server";

import { isDevelopment, isProductionBuild, siteAccessGate } from "@/lib/env";
import {
  carriesLanguage,
  isNonPage,
  isPrivateArea,
  localeFromPath,
  localizedHref,
  stripLocale,
} from "@/lib/locale-path";
import {
  LOCALE_COOKIE,
  LOCALE_HEADER,
  localeCookieOptions,
  resolveLocale,
} from "@/server/domain/locale";
import { checkAccess } from "@/server/http/access-gate";
import { isSameOriginRequest } from "@/server/http/responses";

/**
 * Four request-time steps that a static header in `next.config.ts` cannot be.
 *
 * 0. **The access gate** (D-0053): a shared code in front of the whole site
 *    while it is in Vercel production and not yet launched.
 * 1. **Content-Security-Policy with a per-request nonce.** Next.js reads the
 *    nonce from the policy on the request and stamps it on its own scripts, so
 *    a script an attacker injects (no nonce) does not run. `strict-dynamic`
 *    lets a nonced script load the bundles it needs and nothing else.
 * 2. **Cross-site writes to the API are refused.** The session cookie is
 *    `SameSite=Lax`, which already keeps it off a cross-site POST. This is the
 *    second layer for the same attack, and it also stops a login CSRF, where
 *    the cookie does not exist yet. It is an Origin check, not a token: the
 *    native apps authenticate with a bearer token and send no `Origin`, so a
 *    token scheme would only get in their way (D-0024).
 * 3. **The language of the address** (D-0057), for pages only and after 0 and
 *    1: `/ar/x` is rewritten to the route `/x` and marked Arabic; a page
 *    without the prefix is marked English, or sent to its `/ar` address when
 *    the visitor's remembered or browser language is Arabic. The API is never
 *    prefixed, so no `/ar/api/...` request can skip the Origin check by
 *    arriving as a page: it is refused here.
 */

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function proxy(request: NextRequest): NextResponse | Response {
  // The lock on the front door (D-0053) comes before everything else, the API
  // included: until launch nobody reaches a page or a route without the code.
  const refused = checkAccess(request, siteAccessGate());
  if (refused) return refused;

  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    // Unconditional for API writes: no request header can switch it off. (The
    // prefetch exemption below belongs to pages only. It used to sit in the
    // matcher, where two request headers skipped this check for the API too.)
    if (UNSAFE_METHODS.has(request.method) && !isSameSiteWrite(request)) {
      return NextResponse.json(
        {
          error: {
            code: "forbidden",
            message: "Cross-site requests are not accepted.",
          },
        },
        { status: 403 },
      );
    }
    // JSON has nothing for a script policy to govern. The API's language is
    // the cookie's or the browser's, never a header the caller made up.
    const headers = new Headers(request.headers);
    headers.delete(LOCALE_HEADER);
    return NextResponse.next({ request: { headers } });
  }

  const routed = routeLanguage(request);
  if ("response" in routed) return routed.response;

  // A prefetch (next/link) renders nothing a page will run, so it needs no
  // policy of its own. It still carries the address's language.
  if (
    request.headers.has("next-router-prefetch") ||
    request.headers.get("purpose") === "prefetch"
  ) {
    return pass(request, routed);
  }

  return pass(request, routed, true);
}

const NOT_FOUND = () =>
  NextResponse.json(
    { error: { code: "not_found", message: "Not found." } },
    { status: 404 },
  );

/** What the language step decided for a page request that goes on. */
interface Routed {
  /** Where the route lives, when the address is not the route's own. */
  rewriteTo: URL | null;
  /** The language the address chose; null on a private area. */
  locale: "en" | "ar" | null;
  /** The address chose Arabic and the cookie does not say so yet. */
  rememberArabic: boolean;
}

/**
 * The language step (D-0057). Runs on every non-API request, after the gate.
 *
 * - `/ar/...` of a non-page (API, build files, a file, a metadata route) or of
 *   a private area (dashboard, account, applications, admin, school, dev) is a
 *   404: those have one address, and a rewrite of `/ar/api/...` to `/api/...`
 *   would arrive past the API Origin check above.
 * - `/ar/...` otherwise is rewritten to the route and marked Arabic. One prefix
 *   is stripped, no more: `/ar/ar/x` becomes `/ar/x`, which no route owns, so
 *   it is the site's 404.
 * - A language-carrying page without the prefix is English. A GET/HEAD from a
 *   visitor whose cookie (else Accept-Language) is Arabic is sent to the
 *   `/ar` address instead; a crawler sends neither and reads English.
 * - Anything else (the private areas, files) is not marked: the cookie decides.
 */
function routeLanguage(request: NextRequest): { response: Response } | Routed {
  const { pathname } = request.nextUrl;

  if (localeFromPath(pathname)) {
    const bare = stripLocale(pathname);
    // A private area has one address (D-0057): its `/ar` spelling is no page.
    if (isNonPage(bare) || isPrivateArea(bare)) {
      return { response: NOT_FOUND() };
    }
    const rewriteTo = request.nextUrl.clone();
    rewriteTo.pathname = bare;
    return {
      rewriteTo,
      locale: "ar",
      rememberArabic:
        isNavigation(request) &&
        request.cookies.get(LOCALE_COOKIE)?.value !== "ar",
    };
  }

  if (!carriesLanguage(pathname)) {
    return { rewriteTo: null, locale: null, rememberArabic: false };
  }

  const wantsArabic =
    resolveLocale(
      request.cookies.get(LOCALE_COOKIE)?.value,
      request.headers.get("accept-language"),
    ) === "ar";
  if (wantsArabic && (request.method === "GET" || request.method === "HEAD")) {
    const target = request.nextUrl.clone();
    target.pathname = localizedHref(pathname, "ar");
    const response = NextResponse.redirect(target, 307);
    // It depends on who asks: nothing may keep it for the next visitor.
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Vary", "Cookie, Accept-Language");
    return { response };
  }
  return { rewriteTo: null, locale: "en", rememberArabic: false };
}

/**
 * A real page visit, the only kind that may change the remembered language: a
 * GET/HEAD that the browser itself says is a document load,
 * `Sec-Fetch-Mode: navigate`. Anything else is not: a prefetch and an
 * app-router data fetch send `cors`, `Purpose: prefetch` or nothing. A missing
 * `Sec-Fetch-Mode` (curl, a crawler, a browser too old to send Fetch Metadata)
 * is NOT a visit: such a client's prefetch cannot be told from its visit, and
 * the cost of not remembering is a cookie it never set.
 *
 * Next 16.3.8 removes `RSC`, `Next-Router-Prefetch` and `_rsc` before the proxy
 * runs (measured on a real server: only `Purpose` survives, the `_rsc`
 * parameter is gone from `nextUrl`), so none of them can be relied on here.
 */
function isNavigation(request: NextRequest): boolean {
  return (
    (request.method === "GET" || request.method === "HEAD") &&
    request.headers.get("sec-fetch-mode") === "navigate" &&
    // A top-level document, not an iframe: a cross-site frame's cookie is not ours to set.
    request.headers.get("sec-fetch-dest") === "document" &&
    request.headers.get("purpose") !== "prefetch" &&
    // Speculation-rules prefetch and prerender send `Sec-Purpose`, not `Purpose`.
    !request.headers.get("sec-purpose")?.startsWith("prefetch") &&
    !request.headers.has("next-router-prefetch")
  );
}

/**
 * Forward the request to its route with the language header, which is always
 * set from the address or removed: a client's own copy is never believed.
 */
function pass(
  request: NextRequest,
  routed: Routed,
  withPolicy = false,
): NextResponse {
  const headers = new Headers(request.headers);
  headers.delete(LOCALE_HEADER);
  if (routed.locale) headers.set(LOCALE_HEADER, routed.locale);

  const policy = withPolicy ? contentSecurityPolicy() : null;
  if (policy) {
    headers.set("x-nonce", policy.nonce);
    headers.set("Content-Security-Policy", policy.value);
  }

  const response = routed.rewriteTo
    ? NextResponse.rewrite(routed.rewriteTo, { request: { headers } })
    : NextResponse.next({ request: { headers } });
  if (policy) response.headers.set("Content-Security-Policy", policy.value);
  if (routed.rememberArabic) {
    response.cookies.set(
      LOCALE_COOKIE,
      "ar",
      localeCookieOptions(isProductionBuild()),
    );
  }
  return response;
}

/**
 * Whether a state-changing API request may have come from this site, or from
 * a client that is not a browser page at all.
 *
 * A browser always sends `Origin` on a cross-site POST and `Sec-Fetch-Site`
 * on every request, and a page cannot forge either. A request with neither is
 * not from a browser page (a native app, `curl`, another server) and carries
 * no victim's cookies, so it is allowed.
 */
function isSameSiteWrite(request: Request): boolean {
  // A bearer token with no cookie is not ambient authority: a browser never
  // attaches an Authorization header by itself, so there is nothing to forge.
  // This lets an app wrapper (Capacitor, Ionic) whose pages send an Origin of
  // `capacitor://localhost` call the API with its token.
  const bearer = /^Bearer\s+\S/i.test(
    request.headers.get("authorization") ?? "",
  );
  if (bearer && !request.headers.has("cookie")) return true;

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") return false;
  return isSameOriginRequest(request);
}

function contentSecurityPolicy(): { nonce: string; value: string } {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = isDevelopment();

  const value = [
    "default-src 'self'",
    // `unsafe-eval` only under `next dev`: React uses eval there to rebuild
    // server stack traces in the browser. Production never needs it.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Stylesheets are served from this origin. A few components set a CSS
    // custom property or a width in a `style` attribute, which only the
    // `-attr` directive governs; style attributes cannot run script.
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    // School photographs are third-party addresses (see SchoolCard).
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
  return { nonce, value };
}

export const config = {
  // Everything except the public build files and the two icons, each anchored
  // so a lookalike (`/_next/staticx`, `/favicon.icox`) is still covered. The API
  // is included on purpose: its writes are checked here, and the access gate
  // (D-0053) must see it.
  matcher: [
    "/((?!_next/static/|_next/image(?:/|$)|favicon\\.ico$|icon\\.svg$).*)",
  ],
};
