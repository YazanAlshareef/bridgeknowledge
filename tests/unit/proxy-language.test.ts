import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { proxy } from "@/proxy";

/**
 * The language step of the proxy (D-0057), against the real function: a
 * Request goes in, a Response comes out. The security properties come first
 * (the gate and the Origin check run before any rewrite), then the routing.
 */

const ORIGIN = "https://bridge.test";

function req(
  path: string,
  init: { method?: string; headers?: Record<string, string> } = {},
) {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: init.method ?? "GET",
    headers: { host: "bridge.test", ...init.headers },
  });
}

/** Where the proxy sent the request inside the app, or null when it did not. */
const rewrittenTo = (r: Response) => {
  const to = r.headers.get("x-middleware-rewrite");
  return to ? new URL(to).pathname + new URL(to).search : null;
};

/** A request header the route handler will see. */
const forwarded = (r: Response, name: string) =>
  r.headers.get(`x-middleware-request-${name}`);

const redirectedTo = (r: Response) => {
  const to = r.headers.get("location");
  return r.status === 307 && to
    ? new URL(to).pathname + new URL(to).search
    : null;
};

afterEach(() => vi.unstubAllEnvs());

describe("an Arabic address is rewritten to the route and marked Arabic", () => {
  it.each([
    ["/ar", "/"],
    ["/ar/", "/"],
    ["/ar/schools", "/schools"],
    ["/ar/schools?country=SA&page=2", "/schools?country=SA&page=2"],
    ["/ar/schools/oak/courses/general", "/schools/oak/courses/general"],
    ["/ar/how-it-works", "/how-it-works"],
    ["/ar/login?next=/ar/schools", "/login?next=/ar/schools"],
  ])("%s serves %s", (from, to) => {
    const response = proxy(req(from));
    expect(response.status).toBe(200);
    expect(rewrittenTo(response)).toBe(to);
    expect(forwarded(response, "x-bk-locale")).toBe("ar");
  });

  it("still carries this request's nonce and policy", () => {
    const response = proxy(req("/ar/schools"));
    expect(response.headers.get("content-security-policy")).toMatch(
      /script-src 'self' 'nonce-[A-Za-z0-9+/=]+'/,
    );
    expect(forwarded(response, "x-nonce")).toMatch(/^[A-Za-z0-9+/=]+$/);
  });

  it("rewrites a prefetch too, with the language and no policy of its own", () => {
    const response = proxy(
      req("/ar/schools", { headers: { "next-router-prefetch": "1" } }),
    );
    expect(rewrittenTo(response)).toBe("/schools");
    expect(forwarded(response, "x-bk-locale")).toBe("ar");
    expect(response.headers.get("content-security-policy")).toBeNull();
  });
});

describe("the private areas have one address: under /ar they are a 404", () => {
  it.each([
    "/ar/dashboard",
    "/ar/account/privacy",
    "/ar/applications/abc",
    "/ar/admin",
    "/ar/admin/login",
    "/ar/admin/agents/executions/1",
    "/ar/school",
    "/ar/school/",
    "/ar/dev/design-system",
  ])("%s", (path) => {
    for (const headers of [{}, { "sec-fetch-mode": "navigate" }] as Record<
      string,
      string
    >[]) {
      const response = proxy(req(path, { headers }));
      expect(response.status).toBe(404);
      expect(rewrittenTo(response)).toBeNull();
      // A 404 writes no language preference.
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });

  it("leaves the unprefixed private areas as they were: no mark, no redirect", () => {
    const response = proxy(
      req("/dashboard", { headers: { cookie: "bk_locale=ar" } }),
    );
    expect(response.status).toBe(200);
    expect(forwarded(response, "x-bk-locale")).toBeNull();
  });

  it("does not take /ar/schools for the private /school", () => {
    expect(rewrittenTo(proxy(req("/ar/schools")))).toBe("/schools");
  });
});

describe("an unprefixed page is English, or goes to its Arabic address", () => {
  it("serves English to a visitor with no preference, and marks it", () => {
    const response = proxy(req("/schools"));
    expect(response.status).toBe(200);
    expect(rewrittenTo(response)).toBeNull();
    expect(forwarded(response, "x-bk-locale")).toBe("en");
  });

  it("serves English to a visitor whose cookie says English, whatever the browser says", () => {
    const response = proxy(
      req("/schools", {
        headers: { cookie: "bk_locale=en", "accept-language": "ar-SA" },
      }),
    );
    expect(forwarded(response, "x-bk-locale")).toBe("en");
    expect(redirectedTo(response)).toBeNull();
  });

  it("serves a crawler English (no cookie, no Accept-Language)", () => {
    expect(forwarded(proxy(req("/")), "x-bk-locale")).toBe("en");
  });

  it.each([
    ["/", "/ar"],
    ["/schools", "/ar/schools"],
    ["/schools?country=SA&page=2", "/ar/schools?country=SA&page=2"],
    ["/schools/oak/courses/general", "/ar/schools/oak/courses/general"],
    ["/login?next=%2Fschools", "/ar/login?next=%2Fschools"],
    ["/privacy", "/ar/privacy"],
  ])("sends %s to %s when the cookie says Arabic (307)", (from, to) => {
    const response = proxy(req(from, { headers: { cookie: "bk_locale=ar" } }));
    expect(redirectedTo(response)).toBe(to);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toMatch(/cookie/i);
  });

  it("sends an Arabic-first browser with no cookie the same way (D-0019)", () => {
    const response = proxy(
      req("/schools", { headers: { "accept-language": "ar-SA,en;q=0.5" } }),
    );
    expect(redirectedTo(response)).toBe("/ar/schools");
  });

  it("redirects a HEAD but never a POST", () => {
    const cookie = { cookie: "bk_locale=ar" };
    expect(
      redirectedTo(proxy(req("/schools", { method: "HEAD", headers: cookie }))),
    ).toBe("/ar/schools");
    const post = proxy(req("/schools", { method: "POST", headers: cookie }));
    expect(redirectedTo(post)).toBeNull();
    expect(forwarded(post, "x-bk-locale")).toBe("en");
  });

  it("leaves the private areas to the cookie: no redirect, no mark", () => {
    for (const path of [
      "/dashboard",
      "/account/privacy",
      "/applications/abc",
      "/admin/login",
      "/school",
      "/dev/design-system",
    ]) {
      const response = proxy(
        req(path, { headers: { cookie: "bk_locale=ar" } }),
      );
      expect(response.status, path).toBe(200);
      expect(redirectedTo(response), path).toBeNull();
      expect(forwarded(response, "x-bk-locale"), path).toBeNull();
    }
  });

  it("never redirects files, build output or metadata routes", () => {
    for (const path of [
      "/robots.txt",
      "/sitemap.xml",
      "/opengraph-image",
      "/opengraph-image-abc123",
      "/icon.svg",
      "/apple-icon.png",
      "/_next/image",
    ]) {
      const response = proxy(
        req(path, { headers: { cookie: "bk_locale=ar" } }),
      );
      expect(redirectedTo(response), path).toBeNull();
      expect(rewrittenTo(response), path).toBeNull();
    }
  });
});

describe("the language header is never believed from the client", () => {
  it("overwrites a forged header on a page", () => {
    expect(
      forwarded(
        proxy(req("/schools", { headers: { "x-bk-locale": "ar" } })),
        "x-bk-locale",
      ),
    ).toBe("en");
    expect(
      forwarded(
        proxy(req("/ar/schools", { headers: { "x-bk-locale": "en" } })),
        "x-bk-locale",
      ),
    ).toBe("ar");
  });

  it("removes it on a private area and on the API", () => {
    const override = (r: Response) =>
      r.headers.get("x-middleware-override-headers") ?? "";
    for (const path of ["/dashboard", "/api/v1/health"]) {
      const response = proxy(req(path, { headers: { "x-bk-locale": "ar" } }));
      expect(forwarded(response, "x-bk-locale"), path).toBeNull();
      expect(override(response).split(","), path).not.toContain("x-bk-locale");
    }
  });
});

describe("what is never reachable under /ar", () => {
  it.each([
    "/ar/api/v1/auth/login",
    "/ar/api/v1/preferences/locale",
    "/ar/api",
    "/ar/_next/static/chunks/a.js",
    "/ar/_next/image",
    "/ar/favicon.ico",
    "/ar/robots.txt",
    "/ar/sitemap.xml",
    "/ar/opengraph-image",
    "/ar/icon.svg",
  ])("%s is a 404, not a rewrite", (path) => {
    const response = proxy(req(path));
    expect(response.status).toBe(404);
    expect(rewrittenTo(response)).toBeNull();
  });

  it("refuses a cross-site POST to /ar/api as a 404, never as a page that skips the Origin check", () => {
    const response = proxy(
      req("/ar/api/v1/auth/login", {
        method: "POST",
        headers: { origin: "https://evil.test" },
      }),
    );
    expect(response.status).toBe(404);
    expect(rewrittenTo(response)).toBeNull();
  });

  it("strips one prefix only: /ar/ar/x reaches /ar/x, which no route owns", () => {
    const response = proxy(req("/ar/ar/schools"));
    expect(rewrittenTo(response)).toBe("/ar/schools");
  });

  it("is exact about case and segments: /AR and /arx are not Arabic", () => {
    for (const path of ["/AR/schools", "/Ar", "/arx/schools", "/arabic"]) {
      const response = proxy(req(path));
      expect(rewrittenTo(response), path).toBeNull();
      expect(forwarded(response, "x-bk-locale"), path).toBe("en");
    }
  });
});

describe("the API Origin check is unchanged and runs first", () => {
  it("still refuses a cross-site POST to the unprefixed API", () => {
    const response = proxy(
      req("/api/v1/auth/login", {
        method: "POST",
        headers: { origin: "https://evil.test" },
      }),
    );
    expect(response.status).toBe(403);
  });

  it("never prefixes or redirects the API, whatever the cookie says", () => {
    const response = proxy(
      req("/api/v1/schools", { headers: { cookie: "bk_locale=ar" } }),
    );
    expect(response.status).toBe(200);
    expect(redirectedTo(response)).toBeNull();
    expect(rewrittenTo(response)).toBeNull();
  });

  it("accepts a same-origin POST from an /ar page to the unprefixed API", () => {
    const response = proxy(
      req("/api/v1/preferences/locale", {
        method: "POST",
        headers: {
          origin: ORIGIN,
          "sec-fetch-site": "same-origin",
          referer: `${ORIGIN}/ar/schools`,
        },
      }),
    );
    expect(response.status).toBe(200);
  });
});

describe("the access gate comes before the language step", () => {
  const CODE = "a-long-shared-access-code";

  it("answers 401 before rewriting or redirecting", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("SITE_ACCESS_CODE", CODE);
    for (const [path, headers] of [
      ["/ar/schools", {}],
      ["/schools", { cookie: "bk_locale=ar" }],
      ["/ar/api/v1/health", {}],
      ["/ar/ar/x", {}],
    ] as const) {
      const response = proxy(req(path, { headers }));
      expect(response.status, path).toBe(401);
      expect(rewrittenTo(response), path).toBeNull();
      expect(response.headers.get("location"), path).toBeNull();
    }
  });

  it("answers 503 when production has no usable code, for /ar too", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("SITE_ACCESS_CODE", "");
    expect(proxy(req("/ar/schools")).status).toBe(503);
  });

  it("lets a request with the code through to the rewrite", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("SITE_ACCESS_CODE", CODE);
    const auth = `Basic ${Buffer.from(`o:${CODE}`).toString("base64")}`;
    const response = proxy(
      req("/ar/schools", { headers: { authorization: auth } }),
    );
    expect(rewrittenTo(response)).toBe("/schools");
  });
});

describe("a visit to an Arabic page is remembered", () => {
  const setCookie = (r: Response) => r.headers.get("set-cookie") ?? "";

  const NAVIGATE = {
    "sec-fetch-mode": "navigate",
    "sec-fetch-dest": "document",
  };

  it("sets the cookie to ar on a browser's document visit when it is missing or says English", () => {
    for (const headers of [
      { ...NAVIGATE },
      { ...NAVIGATE, cookie: "bk_locale=en" },
    ] as Record<string, string>[]) {
      const cookie = setCookie(proxy(req("/ar/schools", { headers })));
      expect(cookie).toMatch(/bk_locale=ar/);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=lax/i);
      expect(cookie).toMatch(/Path=\//);
    }
  });

  it("leaves it alone when it already says Arabic", () => {
    const response = proxy(
      req("/ar/schools", {
        headers: { ...NAVIGATE, cookie: "bk_locale=ar" },
      }),
    );
    expect(setCookie(response)).toBe("");
  });

  it("does not change the choice unless the browser says it is a document visit", () => {
    const visit = (
      path: string,
      headers: Record<string, string> = {},
      method = "GET",
    ) => setCookie(proxy(req(path, { headers, method })));
    // No Fetch Metadata at all (an old browser's prefetch, curl, a crawler):
    // not a visit. Only `Sec-Fetch-Mode: navigate` is.
    expect(visit("/ar/schools")).toBe("");
    // A prefetch or app-router fetch, whatever else it sends.
    for (const headers of [
      { "sec-fetch-mode": "cors" },
      { "sec-fetch-mode": "no-cors" },
      { "sec-fetch-mode": "same-origin" },
      { ...NAVIGATE, purpose: "prefetch" },
      { ...NAVIGATE, "sec-purpose": "prefetch" },
      { ...NAVIGATE, "sec-purpose": "prefetch;prerender" },
      { ...NAVIGATE, "sec-fetch-dest": "iframe" },
      { "sec-fetch-mode": "navigate" },
      { ...NAVIGATE, "next-router-prefetch": "1" },
    ]) {
      expect(visit("/ar/schools", headers), JSON.stringify(headers)).toBe("");
    }
    expect(visit("/ar/schools", NAVIGATE, "POST")).toBe("");
    // A browser's document load does.
    expect(visit("/ar/schools", NAVIGATE)).toMatch(/bk_locale=ar/);
    expect(visit("/ar/schools", NAVIGATE, "HEAD")).toMatch(/bk_locale=ar/);
  });

  it("never sets it on an English page", () => {
    expect(setCookie(proxy(req("/schools")))).toBe("");
  });
});
