import type { MetadataRoute } from "next";

import { languageAlternates, localizedHref } from "@/lib/locale-path";

/**
 * One sitemap entry per page per language (D-0057), each carrying the same
 * set of alternates (English, Arabic, `x-default`), so a crawler can pair the
 * two addresses from either side. Pure: the sitemap route feeds it paths.
 */
export function localizedSitemapEntries(
  pages: { path: string; lastModified?: Date }[],
  origin: string,
): MetadataRoute.Sitemap {
  return pages.flatMap(({ path, lastModified }) => {
    const languages = languageAlternates(path, origin);
    return (["en", "ar"] as const).map((locale) => ({
      url: new URL(localizedHref(path, locale), origin).href,
      ...(lastModified ? { lastModified } : {}),
      alternates: { languages },
    }));
  });
}
