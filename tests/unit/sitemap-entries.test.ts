import { describe, expect, it } from "vitest";

import { localizedSitemapEntries } from "@/lib/sitemap-entries";

describe("localizedSitemapEntries", () => {
  const origin = "https://bridge.example";
  const when = new Date("2026-10-01T00:00:00Z");

  it("lists a page in both languages with the same alternates", () => {
    const entries = localizedSitemapEntries(
      [{ path: "/schools/oak", lastModified: when }],
      origin,
    );
    const languages = {
      en: "https://bridge.example/schools/oak",
      ar: "https://bridge.example/ar/schools/oak",
      "x-default": "https://bridge.example/schools/oak",
    };
    expect(entries).toEqual([
      { url: languages.en, lastModified: when, alternates: { languages } },
      { url: languages.ar, lastModified: when, alternates: { languages } },
    ]);
  });

  it("keeps the homepage as the root and /ar, and omits a missing date", () => {
    const [en, ar] = localizedSitemapEntries([{ path: "/" }], origin);
    expect(en.url).toBe("https://bridge.example/");
    expect(ar.url).toBe("https://bridge.example/ar");
    expect(en).not.toHaveProperty("lastModified");
  });
});
