import { NextResponse, type NextRequest } from "next/server";

import {
  adminHosts,
  isDevelopment,
  publicEnv,
  siteAccessGate,
} from "@/lib/env";
import { THEME_COOKIE, themeFromQuery } from "@/lib/theme-preview";
import { checkAccess } from "@/server/http/access-gate";
import { routeForHost } from "@/server/http/admin-host";
import { isSameOriginRequest } from "@/server/http/responses";

/**
 * Three request-time guards that a static header in `next.config.ts` cannot be.
 *
 * 0. **The access gate** (D-0053): a shared code in front of the whole site
 *    while it is in Vercel production and not yet launched.
 * 0b. **The admin host** (D-0075): with `ADMIN_HOST` set, the admin area
 *    answers only on that address and the public address answers 404 for it.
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
 */

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function proxy(request: NextRequest): NextResponse | Response {
  // The lock on the front door (D-0053) comes before everything else, the API
  // included: until launch nobody reaches a page or a route without the code.
  const refused = checkAccess(request, siteAccessGate());
  if (refused) return refused;

  const route = routeForHost({
    host: request.headers.get("host") ?? request.nextUrl.host,
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    adminHosts: adminHosts(),
    publicOrigin: publicEnv.NEXT_PUBLIC_APP_URL,
  });
  switch (route.kind) {
    case "not-found-api":
      return NextResponse.json(
        { error: { code: "not_found", message: "Not found." } },
        { status: 404 },
      );
    case "not-found-page":
      // A path no route matches, so Next renders the site's own 404 page with
      // a 404 status, under the same script policy as any other page.
      return withContentSecurityPolicy(request, NOT_FOUND_PATH);
    case "redirect":
      return NextResponse.redirect(new URL(route.location, request.url), 307);
    case "robots-disallow":
      return new Response("User-agent: *\nDisallow: /\n", {
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "x-robots-tag": "noindex, nofollow",
        },
      });
    case "pass":
      return route.adminHost
        ? noIndex(routeRequest(request))
        : routeRequest(request);
  }
}

/** Nothing on the admin host is for search engines, whatever SITE_INDEXING says. */
function noIndex<T extends NextResponse | Response>(response: T): T {
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

/** No page lives here; rewriting to it renders `not-found.tsx` with a 404. */
const NOT_FOUND_PATH = "/_bk/not-found";

function routeRequest(request: NextRequest): NextResponse | Response {
  const { pathname } = request.nextUrl;

  // v2 palette preview (docs/design/V2_DIRECTION.md): `?theme=a|b|off` stores
  // the choice and reloads the same address without it. Pages only.
  const chosen = pathname.startsWith("/api/")
    ? null
    : themeFromQuery(request.nextUrl.searchParams.get("theme"));
  if (chosen) {
    const clean = request.nextUrl.clone();
    clean.searchParams.delete("theme");
    const redirect = NextResponse.redirect(clean);
    if (chosen === "off") redirect.cookies.delete(THEME_COOKIE);
    else
      redirect.cookies.set(THEME_COOKIE, chosen, {
        path: "/",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
      });
    return redirect;
  }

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
    // JSON has nothing for a script policy to govern.
    return NextResponse.next();
  }

  // A prefetch (next/link) renders nothing a page will run, so it needs no
  // policy of its own.
  if (
    request.headers.has("next-router-prefetch") ||
    request.headers.get("purpose") === "prefetch"
  ) {
    return NextResponse.next();
  }

  return withContentSecurityPolicy(request);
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

function withContentSecurityPolicy(
  request: NextRequest,
  rewriteTo?: string,
): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = isDevelopment();

  const policy = [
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

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);

  const response = rewriteTo
    ? NextResponse.rewrite(new URL(rewriteTo, request.url), {
        request: { headers },
      })
    : NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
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
