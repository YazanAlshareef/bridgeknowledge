import type { Metadata } from "next";

import type { Locale } from "@/lib/locale";

/**
 * The site-wide <title> template, description and brand, per locale. A page
 * that sets only `title` gets "<title> · <brand>" in the reader's language.
 *
 * The Arabic here is awaiting a native read (docs/TASKS.md); it says only what
 * the English says, and makes no claim the platform cannot back.
 */
const SITE_COPY = {
  en: {
    brand: "Bridge Knowledge",
    description:
      "Find, compare and apply to English language schools, and manage the whole journey from first search to first day of class.",
  },
  ar: {
    brand: "بريدج نولدج",
    description:
      "ابحث عن معاهد اللغة الإنجليزية وقارن بينها وقدّم طلبك، وتابع مسار طلبك كاملًا من أول بحث إلى أول يوم دراسة.",
  },
} satisfies Record<Locale, { brand: string; description: string }>;

/**
 * A page title with the brand, for the one page the template cannot reach:
 * the home page shares its segment with the root layout, and a layout's
 * template applies only to the segments below it.
 */
export function brandedTitle(locale: Locale, pageTitle: string): string {
  return `${pageTitle} · ${SITE_COPY[locale].brand}`;
}

export function siteMetadata(locale: Locale, baseUrl: string): Metadata {
  const { brand, description } = SITE_COPY[locale];
  return {
    // Absolute base for Open Graph and canonical URLs, so a shared link
    // previews with this site's own origin rather than a relative path.
    metadataBase: new URL(baseUrl),
    title: { default: brand, template: `%s · ${brand}` },
    description,
    // Each page's own address, without its query string: a filtered search is
    // one page, not a thousand.
    alternates: { canonical: "./" },
    openGraph: { type: "website", siteName: brand },
    twitter: { card: "summary_large_image" },
  };
}
