import type { Metadata } from "next";

import { SITE_COPY } from "@/components/ui/site-copy";
import { publicEnv } from "@/lib/env";
import type { Locale } from "@/lib/locale";
import { languageAlternates } from "@/lib/locale-path";

/**
 * The site's share card (`src/app/opengraph-image.tsx`, English only). A page
 * that sets its own `openGraph` loses the card Next adds from that file, so the
 * helper names it again: a shared link always has a picture.
 */
const SHARE_CARD = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Bridge Knowledge: find, compare and apply to English language schools",
};

/** `og:locale`. `en_GB` is what the school and course pages already sent. */
export const ogLocale = (locale: Locale) =>
  locale === "ar" ? "ar_SA" : "en_GB";

/**
 * Everything a page tells a search engine or a link preview about itself, in
 * the page's own language (D-0057): its title and description, a canonical
 * address for THIS language, the same page in the other language as an
 * `hreflang` alternate (with `x-default` English), and `og:locale` with the
 * other language as the alternate.
 *
 * Next replaces a layout's `openGraph` and `alternates` wholesale when a page
 * sets its own, so every public page goes through here and none can drop
 * `og:locale` or the alternates by setting only part of them.
 *
 * `path` is the page's English path (`/schools/oak`) or its `/ar` one; a query
 * string is ignored (a filtered search is one page). `title` is the page's own
 * words without the brand: the layout's template adds it. Leave it out for the
 * homepage, which is just the brand.
 */
export function pageMetadata(input: {
  locale: Locale;
  path: string;
  title?: string;
  description?: string;
  robots?: Metadata["robots"];
  images?: { url: string; alt?: string }[];
}): Metadata {
  const { locale, path } = input;
  const other: Locale = locale === "ar" ? "en" : "ar";
  const languages = languageAlternates(path, publicEnv.NEXT_PUBLIC_APP_URL);
  const canonical = languages[locale];
  const copy = SITE_COPY[locale];
  const description = input.description ?? copy.siteDescription;

  return {
    ...(input.title ? { title: input.title } : {}),
    description,
    ...(input.robots ? { robots: input.robots } : {}),
    alternates: { canonical, languages },
    openGraph: {
      type: "website",
      siteName: copy.brand,
      locale: ogLocale(locale),
      alternateLocale: [ogLocale(other)],
      url: canonical,
      title: input.title ?? copy.brand,
      description,
      images: input.images?.length ? input.images : [SHARE_CARD],
    },
  };
}
