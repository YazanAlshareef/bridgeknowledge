import { afterEach, describe, expect, it, vi } from "vitest";

const { catalogueEntries } = vi.hoisted(() => ({
  catalogueEntries: vi.fn(async () => [
    { path: "/schools/example", lastModified: new Date("2026-01-01") },
  ]),
}));
vi.mock("@/server/services/sitemap.service", () => ({
  SitemapService: class {
    catalogueEntries = catalogueEntries;
  },
}));

import buildSitemap from "@/app/sitemap";

/**
 * The sitemap follows the same launch switch as robots.txt and the
 * X-Robots-Tag header: while the site is private it advertises nothing, so the
 * pages are not handed to a crawler that arrives by a link (review finding 8).
 */
afterEach(() => {
  vi.unstubAllEnvs();
  catalogueEntries.mockClear();
});

describe("sitemap.xml and the launch switch", () => {
  it("lists nothing, and does not even read the catalogue, while the site is private", async () => {
    for (const value of ["", " ", "off", "ON", "true", "1", "on "]) {
      vi.stubEnv("SITE_INDEXING", value);
      expect(await buildSitemap(), JSON.stringify(value)).toEqual([]);
    }
    expect(catalogueEntries).not.toHaveBeenCalled();
  });

  it("lists the public pages and the schools once the switch is exactly on", async () => {
    vi.stubEnv("SITE_INDEXING", "on");
    const entries = await buildSitemap();
    const urls = entries.map((entry) => entry.url);
    expect(urls.some((url) => url.endsWith("/how-it-works"))).toBe(true);
    expect(urls.some((url) => url.endsWith("/schools/example"))).toBe(true);
    expect(urls.some((url) => url.includes("/dashboard"))).toBe(false);
  });
});
