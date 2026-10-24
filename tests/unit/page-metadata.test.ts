import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { ogLocale, pageMetadata } from "@/components/seo/page-metadata";
import { SITE_COPY } from "@/components/ui/site-copy";
import { publicEnv } from "@/lib/env";

const origin = new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin;
const at = (path: string) => new URL(path, origin).href;

describe("pageMetadata (D-0057)", () => {
  const en = pageMetadata({ locale: "en", path: "/schools/oak", title: "Oak" });
  const ar = pageMetadata({
    locale: "ar",
    path: "/ar/schools/oak",
    title: "أوك",
  });

  it("gives each language a self-canonical, absolute address", () => {
    expect(en.alternates?.canonical).toBe(at("/schools/oak"));
    expect(ar.alternates?.canonical).toBe(at("/ar/schools/oak"));
  });

  it("lists both languages and x-default, identically from either side", () => {
    expect(en.alternates?.languages).toEqual({
      en: at("/schools/oak"),
      ar: at("/ar/schools/oak"),
      "x-default": at("/schools/oak"),
    });
    expect(ar.alternates?.languages).toEqual(en.alternates?.languages);
  });

  it("sets og:locale with the other language as the alternate", () => {
    expect(en.openGraph).toMatchObject({
      locale: "en_GB",
      alternateLocale: ["ar_SA"],
      url: at("/schools/oak"),
    });
    expect(ar.openGraph).toMatchObject({
      locale: "ar_SA",
      alternateLocale: ["en_GB"],
      url: at("/ar/schools/oak"),
    });
    expect(ogLocale("ar")).toBe("ar_SA");
  });

  it("names the site in the page's language and never mixes scripts", () => {
    expect(en.openGraph).toMatchObject({ siteName: "Bridge Knowledge" });
    expect(ar.openGraph).toMatchObject({ siteName: "بريدج نولدج" });
    expect(JSON.stringify(ar)).not.toMatch(/Bridge Knowledge/);
  });

  it("describes the page in its own language when it has no words of its own", () => {
    expect(en.description).toBe(SITE_COPY.en.siteDescription);
    expect(ar.description).toBe(SITE_COPY.ar.siteDescription);
    expect(ar.description).toMatch(/[؀-ۿ]/);
    expect(ar.description).not.toMatch(/[A-Za-z]/);
  });

  it("leaves the title out for the homepage and keeps robots when asked", () => {
    const home = pageMetadata({ locale: "ar", path: "/" });
    expect(home).not.toHaveProperty("title");
    expect(home.alternates?.canonical).toBe(at("/ar"));
    const noindex = pageMetadata({
      locale: "en",
      path: "/login",
      robots: { index: false, follow: false },
    });
    expect(noindex.robots).toEqual({ index: false, follow: false });
  });

  it("names the site's share card when the page has no picture of its own", () => {
    expect(en.openGraph).toMatchObject({
      images: [{ url: "/opengraph-image", width: 1200, height: 630 }],
    });
  });

  it("carries a share image when the page has one", () => {
    const withImage = pageMetadata({
      locale: "en",
      path: "/schools/oak",
      images: [{ url: "https://img.example/a.jpg", alt: "Oak" }],
    });
    expect(withImage.openGraph).toMatchObject({
      images: [{ url: "https://img.example/a.jpg", alt: "Oak" }],
    });
  });
});

/** Pages with no address per language: the cookie decides, nobody indexes them. */
const PRIVATE = [
  /^admin\//,
  /^dev\//,
  /^dashboard\//,
  /^account\//,
  /^applications\//,
  /^school\//,
];

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return pages(full);
    return name === "page.tsx" ? [full] : [];
  });
}

describe("every language-carrying page sets its metadata through pageMetadata", () => {
  const root = join(process.cwd(), "src/app");
  const list = pages(root)
    .map((file) => relative(root, file))
    .filter((file) => !PRIVATE.some((rule) => rule.test(file)));

  it("covers the public pages", () => {
    expect(list.sort()).toEqual(
      [
        "advisor/page.tsx",
        "compare/page.tsx",
        "complaints/page.tsx",
        "cookies/page.tsx",
        "how-it-works/page.tsx",
        "login/page.tsx",
        "page.tsx",
        "privacy/page.tsx",
        "register/page.tsx",
        "schools/[slug]/courses/[courseSlug]/page.tsx",
        "schools/[slug]/page.tsx",
        "schools/page.tsx",
        "support/page.tsx",
        "terms/page.tsx",
        "visa/page.tsx",
      ].sort(),
    );
  });

  it.each(list)("%s", (file) => {
    const source = readFileSync(join(root, file), "utf8");
    expect(source).toMatch(/pageMetadata\(/);
  });
});

describe("the pages that fell back to the site description have their own (review of D-0057)", () => {
  it("each has a description of its own in both languages, with no Latin in the Arabic", async () => {
    const { SUPPORT_COPY } = await import("@/components/support/support-copy");
    const { VISA_COPY } = await import("@/components/visa/visa-copy");
    const { ADVISOR_COPY } = await import("@/components/advisor/advisor-copy");
    const { COMPARE_COPY } =
      await import("@/components/discovery/compare-copy");
    const { AUTH_COPY } = await import("@/components/auth/auth-copy");
    for (const locale of ["en", "ar"] as const) {
      const all = [
        SUPPORT_COPY[locale].metaDescription,
        VISA_COPY[locale].metaDescription,
        ADVISOR_COPY[locale].metaDescription,
        COMPARE_COPY[locale].metaDescription,
        AUTH_COPY[locale].signInDescription,
      ];
      expect(new Set(all).size).toBe(all.length);
      for (const text of all) {
        expect(text).not.toBe(SITE_COPY[locale].siteDescription);
        expect(text.length).toBeGreaterThan(40);
        if (locale === "ar") {
          expect(text).toMatch(/[؀-ۿ]/);
          expect(text).not.toMatch(/[A-Za-z]/);
        }
        // Guidance, not authority (bridge-design section 5).
        expect(text).not.toMatch(
          /\b(approved|guarantee[sd]?|official)\b|معتمد|مضمون/i,
        );
      }
    }
    expect(VISA_COPY.en.metaDescription).toMatch(/not a government authority/);
    expect(VISA_COPY.ar.metaDescription).toMatch(/ليست جهة حكومية/);
  });
});
