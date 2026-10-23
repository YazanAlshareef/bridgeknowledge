import { describe, expect, it } from "vitest";

import { anonymousActor } from "@/server/auth/context";
import { SchoolSearchService } from "@/server/services/school-search.service";
import { SitemapService } from "@/server/services/sitemap.service";

/**
 * The sitemap advertises exactly the schools the search would show. A page the
 * search hides (a draft, a school with no published course) must not be offered
 * to crawlers, and a listed school must not be missing.
 */
describe("catalogue sitemap", () => {
  it("lists every searchable school once, and only those", async () => {
    const entries = await new SitemapService().catalogueEntries();
    const schoolPaths = entries
      .map((e) => e.path)
      .filter((p) => /^\/schools\/[^/]+$/.test(p));

    const search = await new SchoolSearchService().search(anonymousActor, {
      pageSize: 50,
    });
    expect(schoolPaths).toHaveLength(search.pagination.totalItems);
    expect(new Set(schoolPaths).size).toBe(schoolPaths.length);
    for (const school of search.data) {
      expect(schoolPaths).toContain(`/schools/${school.slug}`);
    }
  });

  it("lists courses only under a listed school, with a modified date", async () => {
    const entries = await new SitemapService().catalogueEntries();
    const schools = new Set(
      entries.map((e) => e.path).filter((p) => /^\/schools\/[^/]+$/.test(p)),
    );
    const coursePaths = entries
      .map((e) => e.path)
      .filter((p) => p.includes("/courses/"));
    expect(coursePaths.length).toBeGreaterThan(0);
    for (const path of coursePaths) {
      expect(schools).toContain(path.split("/courses/")[0]);
    }
    for (const entry of entries) {
      expect(entry.lastModified).toBeInstanceOf(Date);
    }
  });
});

describe("the sitemap file lists both languages (D-0057)", () => {
  it("has an English and an Arabic entry per page, each with reciprocal alternates", async () => {
    const { default: buildSitemap } = await import("@/app/sitemap");
    const entries = await buildSitemap();
    const catalogue = await new SitemapService().catalogueEntries();

    const urls = entries.map((e) => e.url);
    expect(new Set(urls).size).toBe(urls.length);
    // 9 fixed pages + every school and course, in two languages.
    expect(entries).toHaveLength((9 + catalogue.length) * 2);

    for (const entry of entries) {
      const languages = entry.alternates?.languages as Record<string, string>;
      expect(Object.keys(languages).sort()).toEqual(["ar", "en", "x-default"]);
      // Absolute, and this entry is one of its own alternates.
      for (const href of Object.values(languages)) {
        expect(href).toMatch(/^https?:\/\//);
      }
      expect([languages.en, languages.ar]).toContain(entry.url);
      expect(languages["x-default"]).toBe(languages.en);
      // Reciprocal: the other language's entry lists the same set.
      const other = entries.find(
        (e) =>
          e.url === (entry.url === languages.en ? languages.ar : languages.en),
      );
      expect(other?.alternates?.languages).toEqual(languages);
      expect(new URL(languages.ar).pathname).toMatch(/^\/ar(\/|$)/);
      expect(new URL(languages.en).pathname).not.toMatch(/^\/ar(\/|$)/);
    }

    const school = catalogue.find((e) => /^\/schools\/[^/]+$/.test(e.path))!;
    expect(urls.some((u) => new URL(u).pathname === school.path)).toBe(true);
    expect(urls.some((u) => new URL(u).pathname === `/ar${school.path}`)).toBe(
      true,
    );
    expect(urls.some((u) => new URL(u).pathname === "/ar")).toBe(true);
  });
});
