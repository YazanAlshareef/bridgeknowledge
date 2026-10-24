import { describe, expect, it } from "vitest";

import {
  carriesLanguage,
  languageAlternates,
  localeFromPath,
  localizedAddress,
  localizedHref,
  localizedPath,
  stripLocale,
} from "@/lib/locale-path";

describe("localeFromPath", () => {
  it("reads Arabic from the /ar segment only", () => {
    expect(localeFromPath("/ar")).toBe("ar");
    expect(localeFromPath("/ar/")).toBe("ar");
    expect(localeFromPath("/ar/schools")).toBe("ar");
    expect(localeFromPath("/ar/schools/oak/courses/x")).toBe("ar");
  });

  it("is null for everything else, including a lookalike and any case", () => {
    for (const p of [
      "/",
      "/schools",
      "/arabic",
      "/ar-sa",
      "/arx/schools",
      "/AR",
      "/Ar/schools",
      "/schools/ar",
      "/api/v1/ar",
      "",
    ]) {
      expect(localeFromPath(p), p).toBeNull();
    }
  });
});

describe("stripLocale", () => {
  it("removes exactly one /ar prefix", () => {
    expect(stripLocale("/ar")).toBe("/");
    expect(stripLocale("/ar/")).toBe("/");
    expect(stripLocale("/ar/schools")).toBe("/schools");
    expect(stripLocale("/ar/ar/schools")).toBe("/ar/schools");
    expect(stripLocale("/schools")).toBe("/schools");
    expect(stripLocale("/arabic")).toBe("/arabic");
    expect(stripLocale("/")).toBe("/");
  });
});

describe("carriesLanguage", () => {
  it("is true for pages that have an address per language", () => {
    for (const p of [
      "/",
      "/schools",
      "/schools/oak-school",
      "/schools/oak-school/courses/general-english",
      "/how-it-works",
      "/support",
      "/visa",
      "/advisor",
      "/privacy",
      "/terms",
      "/cookies",
      "/compare",
      "/login",
      "/register",
      "/complaints",
    ]) {
      expect(carriesLanguage(p), p).toBe(true);
    }
  });

  it("is false for the private app areas, which follow the cookie", () => {
    for (const p of [
      "/dashboard",
      "/account/privacy",
      "/applications/abc",
      "/admin",
      "/admin/claims",
      "/school",
      "/school/",
      "/dev/design-system",
    ]) {
      expect(carriesLanguage(p), p).toBe(false);
    }
  });

  it("is false for the API, build files, files and metadata routes", () => {
    for (const p of [
      "/api",
      "/api/v1/schools",
      "/_next/static/chunks/a.js",
      "/_next/image",
      "/favicon.ico",
      "/icon.svg",
      "/apple-icon.png",
      "/robots.txt",
      "/sitemap.xml",
      "/opengraph-image",
      "/opengraph-image-1abc",
      "/files/brochure.pdf",
    ]) {
      expect(carriesLanguage(p), p).toBe(false);
    }
  });

  it("does not mistake /schools for the private /school page", () => {
    expect(carriesLanguage("/schools")).toBe(true);
    expect(carriesLanguage("/school")).toBe(false);
    expect(carriesLanguage("/schoolhouse")).toBe(true);
  });

  it("keeps a slug that contains a dot a page, not a file", () => {
    expect(carriesLanguage("/schools/st-marys-2.0")).toBe(true);
  });
});

describe("localizedHref", () => {
  it("puts Arabic pages under /ar and leaves English alone", () => {
    expect(localizedHref("/", "ar")).toBe("/ar");
    expect(localizedHref("/", "en")).toBe("/");
    expect(localizedHref("/schools", "ar")).toBe("/ar/schools");
    expect(localizedHref("/schools", "en")).toBe("/schools");
  });

  it("keeps the query and the fragment", () => {
    expect(localizedHref("/schools?country=SA&page=2", "ar")).toBe(
      "/ar/schools?country=SA&page=2",
    );
    expect(localizedHref("/?destination=SA#explorer", "ar")).toBe(
      "/ar?destination=SA#explorer",
    );
    expect(localizedHref("/ar/schools?q=a", "en")).toBe("/schools?q=a");
    expect(localizedHref("/ar?x=1", "en")).toBe("/?x=1");
  });

  it("is idempotent", () => {
    for (const p of ["/", "/schools", "/schools?x=1#y", "/dashboard"]) {
      const once = localizedHref(p, "ar");
      expect(localizedHref(once, "ar")).toBe(once);
      const back = localizedHref(once, "en");
      expect(localizedHref(back, "en")).toBe(back);
    }
  });

  it("leaves private, API, file and non-path targets unchanged", () => {
    for (const h of [
      "/dashboard",
      "/applications/1",
      "/admin/login",
      "/school",
      "/api/v1/preferences/locale",
      "/robots.txt",
      "#main",
      "?page=2",
      "",
      "mailto:help@example.com",
      "https://example.com/schools",
      "//example.com/schools",
      "schools",
      "javascript:alert(1)",
    ]) {
      expect(localizedHref(h, "ar"), h).toBe(h);
    }
  });

  it("never turns a path into a protocol-relative address", () => {
    expect(localizedHref("//evil.example", "en")).toBe("//evil.example");
    expect(localizedHref("/ar//evil.example", "en")).not.toMatch(/^\/\//);
  });
});

describe("localizedPath (the other language's address for this page)", () => {
  it("swaps the prefix and keeps query and hash", () => {
    expect(localizedPath("/ar/schools?x=1#y", "en")).toBe("/schools?x=1#y");
    expect(localizedPath("/schools?x=1#y", "ar")).toBe("/ar/schools?x=1#y");
    expect(localizedPath("/ar", "en")).toBe("/");
    expect(localizedPath("/", "ar")).toBe("/ar");
  });

  it("changes nothing on a private page", () => {
    expect(localizedPath("/dashboard", "ar")).toBe("/dashboard");
  });
});

describe("languageAlternates", () => {
  const origin = "https://bridge.example";

  it("gives absolute, reciprocal en, ar and x-default addresses", () => {
    const fromEnglish = languageAlternates("/schools/oak", origin);
    const fromArabic = languageAlternates("/ar/schools/oak", origin);
    expect(fromEnglish).toEqual({
      en: "https://bridge.example/schools/oak",
      ar: "https://bridge.example/ar/schools/oak",
      "x-default": "https://bridge.example/schools/oak",
    });
    expect(fromArabic).toEqual(fromEnglish);
  });

  it("uses the bare origin for the homepage", () => {
    expect(languageAlternates("/", origin)).toEqual({
      en: "https://bridge.example/",
      ar: "https://bridge.example/ar",
      "x-default": "https://bridge.example/",
    });
  });

  it("drops the query string: a filtered search is one page", () => {
    expect(languageAlternates("/schools?country=SA", origin).ar).toBe(
      "https://bridge.example/ar/schools",
    );
  });
});

describe("localizedAddress (the other language's address for the page being read)", () => {
  it("moves the path and keeps the query and fragment", () => {
    expect(localizedAddress("/schools?country=gb#x", "ar")).toBe(
      "/ar/schools?country=gb#x",
    );
    expect(localizedAddress("/ar/schools?country=gb", "en")).toBe(
      "/schools?country=gb",
    );
  });

  it("carries the return target of a sign-in page into the same language", () => {
    expect(localizedAddress("/login?next=%2Far%2Fcompare", "en")).toBe(
      "/login?next=%2Fcompare",
    );
    expect(localizedAddress("/ar/login?next=/compare", "ar")).toBe(
      "/ar/login?next=%2Far%2Fcompare",
    );
    expect(
      localizedAddress("/register?next=%2Fschools%2Foak%3Fweeks%3D8", "ar"),
    ).toBe("/ar/register?next=%2Far%2Fschools%2Foak%3Fweeks%3D8");
    // Other parameters are left exactly alone.
    expect(localizedAddress("/login?a=%2Fschools&next=%2Fcompare", "ar")).toBe(
      "/ar/login?a=%2Fschools&next=%2Far%2Fcompare",
    );
  });

  it("leaves a return target that is private, foreign or malformed as it is", () => {
    for (const next of [
      "%2Fdashboard",
      "%2F%2Fevil.example",
      "https%3A%2F%2Fevil.example",
      "%2Fapi%2Fv1%2Fx",
      "",
    ]) {
      expect(localizedAddress(`/login?next=${next}`, "ar")).toBe(
        `/ar/login?next=${next}`,
      );
    }
  });

  it("changes nothing on a private page", () => {
    expect(localizedAddress("/dashboard?next=%2Fcompare", "ar")).toBe(
      "/dashboard?next=%2Fcompare",
    );
  });
});
