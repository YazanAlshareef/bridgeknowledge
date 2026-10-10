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
