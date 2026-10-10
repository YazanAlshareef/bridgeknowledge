import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LegalView } from "@/components/legal/LegalView";
import {
  LEGAL_COPY,
  LEGAL_UPDATED,
  type LegalBlock,
  type LegalSlug,
} from "@/components/legal/legal-copy";
import type { Locale } from "@/lib/locale";
import { SESSION_COOKIE } from "@/server/auth/session-token";
import { LEGAL_VERSION } from "@/server/domain/legal";
import { LOCALE_COOKIE } from "@/server/domain/locale";

const LOCALES: Locale[] = ["en", "ar"];
const SLUGS: LegalSlug[] = ["privacy", "terms", "cookies"];

function textOf(block: LegalBlock): string[] {
  if ("p" in block) return [block.p];
  if ("ul" in block) return block.ul;
  return block.dl.flatMap(({ term, def }) => [term, def]);
}

function allText(locale: Locale, slug: LegalSlug): string[] {
  const doc = LEGAL_COPY[locale].documents[slug];
  return [
    doc.metaTitle,
    doc.metaDescription,
    doc.title,
    doc.lead,
    ...doc.sections.flatMap((s) => [s.heading, ...s.blocks.flatMap(textOf)]),
  ];
}

describe("legal documents", () => {
  it("are versioned by the same date the server records at registration", () => {
    expect(LEGAL_UPDATED).toBe(LEGAL_VERSION);
  });

  it.each(SLUGS)("%s has the same sections in English and Arabic", (slug) => {
    const ids = (locale: Locale) =>
      LEGAL_COPY[locale].documents[slug].sections.map((s) => s.id);
    expect(ids("ar")).toEqual(ids("en"));
  });

  it.each(
    SLUGS.flatMap((slug) => LOCALES.map((locale) => [slug, locale] as const)),
  )("%s (%s) has no em dash and no empty sentence", (slug, locale) => {
    for (const text of allText(locale, slug)) {
      expect(text.trim()).not.toBe("");
      expect(text).not.toContain("—");
    }
  });

  it.each(
    SLUGS.flatMap((slug) => LOCALES.map((locale) => [slug, locale] as const)),
  )("%s (%s) claims nothing the platform cannot back", (slug, locale) => {
    const text = allText(locale, slug).join(" ").toLowerCase();
    for (const claim of [
      "verified by bridge",
      "we guarantee",
      "guaranteed",
      "we issue visa",
      "approved by",
    ]) {
      expect(text).not.toContain(claim);
    }
  });

  it("the cookie notice names exactly the cookies the code sets", () => {
    for (const locale of LOCALES) {
      const blocks: LegalBlock[] = LEGAL_COPY[
        locale
      ].documents.cookies.sections.flatMap((s) => s.blocks as LegalBlock[]);
      const terms = blocks.flatMap((b) =>
        "dl" in b ? b.dl.map((d) => d.term) : [],
      );
      expect(terms.sort()).toEqual([LOCALE_COOKIE, SESSION_COOKIE].sort());
    }
  });

  it.each(SLUGS.flatMap((s) => LOCALES.map((l) => [s, l] as const)))(
    "%s (%s) renders a heading, a contents list and every section",
    (slug, locale) => {
      const html = renderToStaticMarkup(
        <LegalView slug={slug} locale={locale} />,
      );
      const doc = LEGAL_COPY[locale].documents[slug];
      expect(html.match(/<h1/g)).toHaveLength(1);
      expect(html).toContain(doc.title);
      for (const section of doc.sections) {
        expect(html).toContain(`id="${slug}-${section.id}"`);
        expect(html).toContain(`href="#${slug}-${section.id}"`);
      }
    },
  );
});
