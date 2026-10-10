import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "@/proxy";

/**
 * The proxy refuses cross-site writes to the API and puts a fresh nonce in the
 * Content-Security-Policy of every page. Both are security controls, so they
 * are tested against the real function rather than assumed.
 */

function api(method: string, headers: Record<string, string> = {}) {
  return new NextRequest("https://bridge.test/api/v1/auth/login", {
    method,
    headers: { host: "bridge.test", ...headers },
  });
}

describe("cross-site writes to the API", () => {
  it.each(["POST", "PUT", "PATCH", "DELETE"])(
    "refuses a %s from another origin",
    (method) => {
      const response = proxy(api(method, { origin: "https://evil.test" }));
      expect(response.status).toBe(403);
    },
  );

  it("refuses a request the browser marks cross-site", () => {
    const response = proxy(api("POST", { "sec-fetch-site": "cross-site" }));
    expect(response.status).toBe(403);
  });

  it("allows a write from this site's own pages", () => {
    const response = proxy(
      api("POST", {
        origin: "https://bridge.test",
        "sec-fetch-site": "same-origin",
      }),
    );
    expect(response.status).toBe(200);
  });

  it("allows a native app: no Origin, no Sec-Fetch-Site, a bearer token", () => {
    const response = proxy(api("POST", { authorization: "Bearer abc" }));
    expect(response.status).toBe(200);
  });

  it("never blocks a read", () => {
    const response = proxy(api("GET", { origin: "https://evil.test" }));
    expect(response.status).toBe(200);
  });
});

describe("Content-Security-Policy", () => {
  const page = () =>
    proxy(
      new NextRequest("https://bridge.test/schools", {
        headers: { host: "bridge.test" },
      }),
    );

  it("allows only scripts that carry this request's nonce", () => {
    const policy = page().headers.get("content-security-policy") ?? "";
    expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+'/);
    const scriptDirective =
      policy.split("; ").find((d) => d.startsWith("script-src ")) ?? "";
    expect(scriptDirective).not.toContain("unsafe-inline");
    expect(scriptDirective).not.toContain("unsafe-eval");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
  });

  it("uses a different nonce on every request", () => {
    const nonce = (r: Response) =>
      /nonce-([A-Za-z0-9+/=]+)/.exec(
        r.headers.get("content-security-policy") ?? "",
      )?.[1];
    expect(nonce(page())).not.toBe(nonce(page()));
  });

  it("does not put a page policy on API responses", () => {
    expect(proxy(api("GET")).headers.get("content-security-policy")).toBeNull();
  });
});
