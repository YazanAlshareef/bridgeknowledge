import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { demoCatalogueAllowed, siteAccessGate } from "@/lib/env";
import { config as proxyConfig, proxy } from "@/proxy";
import { checkAccess } from "@/server/http/access-gate";

/**
 * The production access gate (D-0053) and the rule that production never
 * loads the demo schools (D-0054). Both are decided from the environment only,
 * so the table tests below are the contract.
 */

const CODE = "correct-horse-battery-staple";
const basic = (user: string, password: string) =>
  `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;

afterEach(() => vi.unstubAllEnvs());

describe("siteAccessGate: when is the site closed?", () => {
  it("is off outside production unless a code is set", () => {
    expect(siteAccessGate({})).toEqual({ mode: "off" });
    expect(siteAccessGate({ VERCEL_ENV: "preview" })).toEqual({ mode: "off" });
    expect(siteAccessGate({ VERCEL_ENV: "development" })).toEqual({
      mode: "off",
    });
  });

  it("a production process with no Vercel marker is production too (system variables switched off, or self-hosted): CLOSED, not open", () => {
    expect(siteAccessGate({ NODE_ENV: "production" })).toEqual({
      mode: "closed",
    });
    expect(siteAccessGate({ NODE_ENV: "production", VERCEL_ENV: "" })).toEqual({
      mode: "closed",
    });
    // The end-to-end server is `next start` (NODE_ENV=production); it opts out on purpose.
    expect(
      siteAccessGate({ NODE_ENV: "production", SITE_ACCESS_GATE: "off" }),
    ).toEqual({ mode: "off" });
    // A preview build also runs with NODE_ENV=production; Vercel's own variable decides.
    expect(
      siteAccessGate({ NODE_ENV: "production", VERCEL_ENV: "preview" }),
    ).toEqual({ mode: "off" });
  });

  it("is ON by default in Vercel production, and fails CLOSED without a usable code", () => {
    expect(siteAccessGate({ VERCEL_ENV: "production" })).toEqual({
      mode: "closed",
    });
    for (const bad of ["", "   ", "short", "123456789012345"]) {
      expect(
        siteAccessGate({ VERCEL_ENV: "production", SITE_ACCESS_CODE: bad }),
      ).toEqual({ mode: "closed" });
    }
  });

  it("asks for the code in production when one of 16+ characters is set", () => {
    expect(
      siteAccessGate({ VERCEL_ENV: "production", SITE_ACCESS_CODE: CODE }),
    ).toEqual({ mode: "code", code: CODE });
    // Surrounding whitespace from a paste is ignored.
    expect(
      siteAccessGate({
        VERCEL_ENV: "production",
        SITE_ACCESS_CODE: `  ${CODE}\n`,
      }),
    ).toEqual({ mode: "code", code: CODE });
  });

  it("a code turns the gate on anywhere, so a preview can be locked too", () => {
    expect(
      siteAccessGate({ VERCEL_ENV: "preview", SITE_ACCESS_CODE: CODE }),
    ).toEqual({ mode: "code", code: CODE });
  });

  it("opens only on the exact value `off`, the launch decision", () => {
    expect(
      siteAccessGate({ VERCEL_ENV: "production", SITE_ACCESS_GATE: "off" }),
    ).toEqual({ mode: "off" });
    for (const nearly of ["OFF", "false", "0", "no", " off", "off "]) {
      expect(
        siteAccessGate({
          VERCEL_ENV: "production",
          SITE_ACCESS_GATE: nearly,
        }),
      ).toEqual({ mode: "closed" });
    }
  });
});

describe("checkAccess", () => {
  const request = (headers: Record<string, string> = {}, path = "/schools") =>
    new Request(`https://bridgeknowledge.test${path}`, { headers });
  const gate = { mode: "code", code: CODE } as const;

  it("lets a request with the right code through, whatever the username", () => {
    for (const user of ["", "owner", "anything"]) {
      expect(
        checkAccess(request({ authorization: basic(user, CODE) }), gate),
      ).toBeNull();
    }
  });

  it("asks for credentials when there are none, or they are wrong, or the wrong kind", async () => {
    for (const authorization of [
      undefined,
      basic("owner", "wrong-code-wrong-code"),
      basic("owner", ""),
      basic("owner", `${CODE}x`),
      "Bearer something",
      "Basic !!!not-base64!!!",
      `Basic ${Buffer.from("no-colon-at-all").toString("base64")}`,
    ]) {
      const response = checkAccess(
        request(authorization ? { authorization } : {}),
        gate,
      );
      expect(response?.status, String(authorization)).toBe(401);
      expect(response?.headers.get("www-authenticate")).toMatch(/^Basic /);
      expect(response?.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("accepts a code that contains a colon (only the first colon splits)", () => {
    const withColon = {
      mode: "code",
      code: "abc:def:ghi:jkl:mno:pqr",
    } as const;
    expect(
      checkAccess(
        request({ authorization: basic("owner", withColon.code) }),
        withColon,
      ),
    ).toBeNull();
  });

  it("answers 503 and offers no way in when the gate is closed (no usable code)", async () => {
    const response = checkAccess(
      request({ authorization: basic("owner", CODE) }),
      { mode: "closed" },
    );
    expect(response?.status).toBe(503);
    expect(response?.headers.get("www-authenticate")).toBeNull();
    expect(response?.headers.get("cache-control")).toBe("no-store");
    expect(await response?.text()).not.toContain(CODE);
  });

  it("exempts only the scheduler tick, which checks its own secret", () => {
    const tick = "/api/v1/internal/worker/tick";
    expect(checkAccess(request({}, tick), gate)).toBeNull();
    expect(checkAccess(request({}, tick), { mode: "closed" })).toBeNull();
    for (const path of [
      `${tick}/`,
      `${tick}x`,
      "/api/v1/internal/worker",
      "/api/v1/health",
      "/",
    ]) {
      expect(checkAccess(request({}, path), gate)?.status, path).toBe(401);
    }
  });

  it("does nothing when the gate is off", () => {
    expect(checkAccess(request(), { mode: "off" })).toBeNull();
  });
});

describe("the proxy applies the gate before anything else", () => {
  const page = (headers: Record<string, string> = {}, path = "/") =>
    new NextRequest(`https://bridgeknowledge.test${path}`, { headers });

  it("production without a code: every page and API route answers 503", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("SITE_ACCESS_CODE", "");
    for (const path of ["/", "/admin/login", "/api/v1/health", "/schools"]) {
      expect(proxy(page({}, path)).status, path).toBe(503);
    }
  });

  it("production with a code: 401 without it, the page with it", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("SITE_ACCESS_CODE", CODE);
    expect(proxy(page()).status).toBe(401);
    expect(proxy(page({}, "/api/v1/health")).status).toBe(401);
    expect(proxy(page({ authorization: basic("o", CODE) })).status).toBe(200);
  });

  it("a cross-site write is still refused once the code is given", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("SITE_ACCESS_CODE", CODE);
    const response = proxy(
      new NextRequest("https://bridgeknowledge.test/api/v1/auth/login", {
        method: "POST",
        headers: {
          authorization: basic("o", CODE),
          origin: "https://evil.test",
        },
      }),
    );
    expect(response.status).toBe(403);
  });

  it("outside production the site is open as before", () => {
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("SITE_ACCESS_CODE", "");
    expect(proxy(page()).status).toBe(200);
  });
});

describe("the proxy matcher leaves out only the public build files", () => {
  // Next compiles each matcher with path-to-regexp; the pattern here is one
  // negative lookahead, so a RegExp over the same text answers the question.
  const pattern = new RegExp(`^${proxyConfig.matcher[0].replace(/^\//, "/")}$`);
  const covered = (path: string) => pattern.test(path);

  it("skips exactly the static build files and the two icons", () => {
    for (const path of [
      "/_next/static/chunks/app.js",
      "/_next/image",
      "/favicon.ico",
      "/icon.svg",
    ]) {
      expect(covered(path), path).toBe(false);
    }
  });

  it("covers lookalikes and everything else, so a prefix cannot bypass the gate", () => {
    for (const path of [
      "/_next/staticx",
      "/_next/static",
      "/_next/imagex",
      "/favicon.icox",
      "/favicon.ico/x",
      "/icon.svgx",
      "/",
      "/admin/login",
      "/api/v1/health",
      "/robots.txt",
    ]) {
      expect(covered(path), path).toBe(true);
    }
  });
});

describe("demoCatalogueAllowed: the 20 invented schools never reach production", () => {
  it("is refused in Vercel production, whatever else is set", () => {
    expect(demoCatalogueAllowed({ VERCEL_ENV: "production" })).toBe(false);
    expect(
      demoCatalogueAllowed({
        VERCEL_ENV: "production",
        NODE_ENV: "development",
      }),
    ).toBe(false);
  });

  it("is refused anywhere NODE_ENV says production and Vercel does not say otherwise", () => {
    expect(demoCatalogueAllowed({ NODE_ENV: "production" })).toBe(false);
  });

  it("is allowed in development, test, preview and an ordinary local shell", () => {
    expect(demoCatalogueAllowed({})).toBe(true);
    expect(demoCatalogueAllowed({ NODE_ENV: "development" })).toBe(true);
    expect(demoCatalogueAllowed({ NODE_ENV: "test" })).toBe(true);
    expect(demoCatalogueAllowed({ VERCEL_ENV: "development" })).toBe(true);
    // A preview build runs with NODE_ENV=production; Vercel's own variable decides.
    expect(
      demoCatalogueAllowed({ VERCEL_ENV: "preview", NODE_ENV: "production" }),
    ).toBe(true);
  });
});
