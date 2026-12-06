import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { adminHosts } from "@/lib/env";
import { proxy } from "@/proxy";
import { routeForHost } from "@/server/http/admin-host";

/**
 * The admin area on its own address (D-0074). Routing, not the lock: the tests
 * check that each host answers for its own half and refers the other half on.
 */

const ADMIN = ["admin.bridge.test"];
const PUBLIC_ORIGIN = "https://bridge.test";

function route(host: string | null, pathname: string, search = "") {
  return routeForHost({
    host,
    pathname,
    search,
    adminHosts: ADMIN,
    publicOrigin: PUBLIC_ORIGIN,
  });
}

describe("adminHosts()", () => {
  it("is empty when unset or blank", () => {
    expect(adminHosts({})).toEqual([]);
    expect(adminHosts({ ADMIN_HOST: "  " })).toEqual([]);
  });

  it("tolerates a pasted URL, a port, a trailing dot and capitals", () => {
    expect(
      adminHosts({
        ADMIN_HOST:
          " https://Admin.Example.com/admin/login , bk-admin.vercel.app:443, x.test. ",
      }),
    ).toEqual(["admin.example.com", "bk-admin.vercel.app", "x.test"]);
  });
});

describe("routeForHost: not split", () => {
  it("passes everything through when no admin host is configured", () => {
    for (const path of ["/", "/admin/claims", "/api/v1/admin/agents"]) {
      expect(
        routeForHost({
          host: "bridge.test",
          pathname: path,
          search: "",
          adminHosts: [],
          publicOrigin: PUBLIC_ORIGIN,
        }),
      ).toEqual({ kind: "pass", adminHost: false });
    }
  });
});

describe("routeForHost: the public host", () => {
  it.each(["/admin", "/admin/", "/admin/login", "/admin/agents/history"])(
    "hides the admin page %s",
    (path) => {
      expect(route("bridge.test", path)).toEqual({ kind: "not-found-page" });
    },
  );

  it.each([
    "/api/v1/admin",
    "/api/v1/admin/agents",
    "/api/v1/admin-auth",
    "/api/v1/admin-auth/login",
  ])("hides the admin API %s", (path) => {
    expect(route("bridge.test", path)).toEqual({ kind: "not-found-api" });
  });

  it("is not fooled by a percent-encoded path", () => {
    expect(route("bridge.test", "/%61dmin/login")).toEqual({
      kind: "not-found-page",
    });
    expect(route("bridge.test", "/api/v1/%61dmin-auth/login")).toEqual({
      kind: "not-found-api",
    });
  });

  it.each([
    "/",
    "/schools",
    "/administration",
    "/api/v1/schools",
    "/api/v1/administer",
    "/api/v1/internal/worker/tick",
  ])("serves the public path %s", (path) => {
    expect(route("bridge.test", path)).toEqual({
      kind: "pass",
      adminHost: false,
    });
  });

  it("treats a missing Host as the public host", () => {
    expect(route(null, "/admin/login")).toEqual({ kind: "not-found-page" });
  });
});

describe("routeForHost: the admin host", () => {
  it("sends the root to the admin home", () => {
    expect(route("admin.bridge.test", "/")).toEqual({
      kind: "redirect",
      location: "/admin/claims",
    });
  });

  it("matches the host whatever its case or port", () => {
    expect(route("ADMIN.bridge.test:443", "/admin/login")).toEqual({
      kind: "pass",
      adminHost: true,
    });
  });

  it.each([
    "/admin/login",
    "/admin/agents",
    "/api/v1/admin/agents",
    "/api/v1/admin-auth/login",
    "/api/v1/auth/logout",
    "/api/v1/preferences",
    "/_next/static/chunk.js",
    "/apple-icon.png",
  ])("serves %s", (path) => {
    expect(route("admin.bridge.test", path)).toEqual({
      kind: "pass",
      adminHost: true,
    });
  });

  it("sends a public page to the public site, keeping the query", () => {
    expect(route("admin.bridge.test", "/schools", "?city=london")).toEqual({
      kind: "redirect",
      location: "https://bridge.test/schools?city=london",
    });
  });

  it("keeps a public page when the public origin is the admin host itself", () => {
    expect(
      routeForHost({
        host: "admin.bridge.test",
        pathname: "/schools",
        search: "",
        adminHosts: ADMIN,
        publicOrigin: "https://admin.bridge.test",
      }),
    ).toEqual({ kind: "pass", adminHost: true });
  });

  it("answers robots.txt with a refusal", () => {
    expect(route("admin.bridge.test", "/robots.txt")).toEqual({
      kind: "robots-disallow",
    });
  });
});

describe("proxy with ADMIN_HOST set", () => {
  afterEach(() => vi.unstubAllEnvs());

  function get(url: string) {
    return new NextRequest(url, { headers: { host: new URL(url).host } });
  }

  it("answers 404 JSON for the admin API on the public host", async () => {
    vi.stubEnv("ADMIN_HOST", "admin.bridge.test");
    const response = proxy(get("https://bridge.test/api/v1/admin/agents"));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "not_found", message: "Not found." },
    });
  });

  it("rewrites an admin page on the public host to the 404 page, with a CSP", () => {
    vi.stubEnv("ADMIN_HOST", "admin.bridge.test");
    const response = proxy(get("https://bridge.test/admin/login"));
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "https://bridge.test/_bk/not-found",
    );
    expect(response.headers.get("content-security-policy")).toContain("nonce-");
  });

  it("serves the admin page on the admin host, marked noindex", () => {
    vi.stubEnv("ADMIN_HOST", "admin.bridge.test");
    const response = proxy(get("https://admin.bridge.test/admin/login"));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("content-security-policy")).toContain("nonce-");
  });

  it("redirects the admin host's root to the admin home", () => {
    vi.stubEnv("ADMIN_HOST", "admin.bridge.test");
    const response = proxy(get("https://admin.bridge.test/"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://admin.bridge.test/admin/claims",
    );
  });

  it("still refuses a cross-site write on the admin host", () => {
    vi.stubEnv("ADMIN_HOST", "admin.bridge.test");
    const response = proxy(
      new NextRequest("https://admin.bridge.test/api/v1/admin-auth/login", {
        method: "POST",
        headers: { host: "admin.bridge.test", origin: "https://evil.test" },
      }),
    );
    expect(response.status).toBe(403);
  });

  it("leaves the admin pages on the one host when unset", () => {
    const response = proxy(get("https://bridge.test/admin/login"));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  });
});
