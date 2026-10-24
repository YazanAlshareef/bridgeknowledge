import { afterEach, describe, expect, it, vi } from "vitest";

import robots, { dynamic as robotsDynamic } from "@/app/robots";
import { indexingAllowed } from "@/lib/env";

import nextConfig from "../../next.config";

/**
 * The site is private until launch: search engines are told to stay away in
 * two independent places (robots.txt and an X-Robots-Tag header), and both
 * fail closed. Only the exact value `on` opens the site.
 */

afterEach(() => vi.unstubAllEnvs());

async function headerValue(): Promise<string | undefined> {
  const rules = await nextConfig.headers!();
  const all = rules.flatMap((rule) => rule.headers);
  return all.find((h) => h.key.toLowerCase() === "x-robots-tag")?.value;
}

describe("the launch switch", () => {
  it("is closed unless SITE_INDEXING is exactly `on`", () => {
    expect(indexingAllowed("on")).toBe(true);
    for (const value of [
      undefined,
      "",
      " ",
      "off",
      "ON",
      "On",
      "true",
      "1",
      "yes",
      "on ",
    ]) {
      expect(indexingAllowed(value), JSON.stringify(value)).toBe(false);
    }
  });
});

describe("robots.txt while the site is private", () => {
  it("disallows everything for every crawler", () => {
    vi.stubEnv("SITE_INDEXING", "");
    const rules = robots().rules;
    const list = Array.isArray(rules) ? rules : [rules];
    expect(list).toHaveLength(1);
    expect(list[0].userAgent).toBe("*");
    expect(list[0].disallow).toBe("/");
    expect(list[0].allow).toBeUndefined();
    expect(robots().sitemap).toBeUndefined();
  });

  it("stays closed for a mistyped switch", () => {
    for (const value of ["ON", "true", "1"]) {
      vi.stubEnv("SITE_INDEXING", value);
      const rules = robots().rules;
      const first = Array.isArray(rules) ? rules[0] : rules;
      expect(first.disallow, value).toBe("/");
    }
  });

  it("opens the public pages, and still hides the private ones, once the switch is on", () => {
    vi.stubEnv("SITE_INDEXING", "on");
    const rules = robots().rules;
    const first = Array.isArray(rules) ? rules[0] : rules;
    expect(first.allow).toBe("/");
    for (const path of [
      "/api/",
      "/account/",
      "/admin/",
      "/applications/",
      "/dashboard",
    ]) {
      expect(first.disallow).toContain(path);
    }
  });
});

describe("the X-Robots-Tag header", () => {
  it("is on every response while the site is private", async () => {
    vi.stubEnv("SITE_INDEXING", "");
    expect(await headerValue()).toBe("noindex, nofollow");
    vi.stubEnv("SITE_INDEXING", "true");
    expect(await headerValue()).toBe("noindex, nofollow");
  });

  it("is applied to every path, so an API or an error page is covered too", async () => {
    vi.stubEnv("SITE_INDEXING", "");
    const rules = await nextConfig.headers!();
    const robotsRule = rules.find((r) =>
      r.headers.some((h) => h.key.toLowerCase() === "x-robots-tag"),
    );
    expect(robotsRule?.source).toBe("/:path*");
  });

  it("is dropped only when the switch is exactly on", async () => {
    vi.stubEnv("SITE_INDEXING", "on");
    expect(await headerValue()).toBeUndefined();
  });

  it("keeps the existing security headers whichever way the switch is set", async () => {
    for (const value of ["", "on"]) {
      vi.stubEnv("SITE_INDEXING", value);
      const rules = await nextConfig.headers!();
      const keys = rules.flatMap((r) => r.headers.map((h) => h.key));
      expect(keys).toEqual(
        expect.arrayContaining([
          "X-Content-Type-Options",
          "X-Frame-Options",
          "Referrer-Policy",
          "Permissions-Policy",
        ]),
      );
    }
  });
});

describe("the two layers always agree", () => {
  it("opens or closes robots.txt and the header together, for every spelling of the switch", async () => {
    for (const value of [
      "",
      " ",
      "off",
      "ON",
      "On",
      "true",
      "1",
      "yes",
      "on ",
      "on",
    ]) {
      vi.stubEnv("SITE_INDEXING", value);
      const rules = robots().rules;
      const first = Array.isArray(rules) ? rules[0] : rules;
      const robotsOpen = first.disallow !== "/";
      const headerOpen = (await headerValue()) === undefined;
      expect(robotsOpen, `robots.txt for ${JSON.stringify(value)}`).toBe(
        indexingAllowed(value),
      );
      expect(headerOpen, `header for ${JSON.stringify(value)}`).toBe(
        indexingAllowed(value),
      );
    }
  });

  it("reads the switch on every request for robots.txt, so it cannot be frozen at build", () => {
    expect(robotsDynamic).toBe("force-dynamic");
  });
});

describe("robots.txt once the switch is on: the exact list that opens at launch", () => {
  // Robots rules match by prefix; "$" ends the match.
  const blocks = (rule: string, path: string) =>
    rule.endsWith("$") ? path === rule.slice(0, -1) : path.startsWith(rule);

  it("hides the private areas and the staff page, and nothing that should be found", () => {
    vi.stubEnv("SITE_INDEXING", "on");
    const rules = robots().rules;
    const first = Array.isArray(rules) ? rules[0] : rules;
    expect(first.disallow).toEqual([
      "/api/",
      "/account/",
      "/admin/",
      "/applications/",
      "/compare",
      "/dashboard",
      "/dev/",
      "/login",
      "/register",
      "/school$",
    ]);
    const disallow = first.disallow as string[];
    for (const path of [
      "/school",
      "/dashboard",
      "/admin/login",
      "/api/v1/health",
    ]) {
      expect(
        disallow.some((rule) => blocks(rule, path)),
        `${path} should be hidden`,
      ).toBe(true);
    }
    // "/school$" ends at the staff page: the whole catalogue stays findable.
    for (const path of [
      "/",
      "/schools",
      "/schools/example",
      "/how-it-works",
      "/support",
    ]) {
      expect(
        disallow.some((rule) => blocks(rule, path)),
        `${path} should be findable`,
      ).toBe(false);
    }
    expect(robots().sitemap).toMatch(/\/sitemap\.xml$/);
  });
});
