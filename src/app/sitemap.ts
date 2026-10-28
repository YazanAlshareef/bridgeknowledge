import type { MetadataRoute } from "next";

import { indexingAllowed, publicEnv } from "@/lib/env";
import { SitemapService } from "@/server/services/sitemap.service";

/** Reads the live catalogue, so it cannot be built ahead of a request. */
export const dynamic = "force-dynamic";

const sitemap = new SitemapService();

/** Pages with fixed addresses that a visitor can reach without an account. */
const STATIC_PATHS = [
  "/",
  "/schools",
  "/how-it-works",
  "/support",
  "/visa",
  "/advisor",
  "/privacy",
  "/terms",
  "/cookies",
];

/**
 * Follows the launch switch like robots.txt and the X-Robots-Tag header: while
 * the site is private (`SITE_INDEXING` is not exactly `on`) it advertises
 * nothing, so no page is handed to a crawler.
 */
export default async function buildSitemap(): Promise<MetadataRoute.Sitemap> {
  if (!indexingAllowed()) return [];
  const at = (path: string) =>
    new URL(path, publicEnv.NEXT_PUBLIC_APP_URL).href;
  const catalogue = await sitemap.catalogueEntries();

  return [
    ...STATIC_PATHS.map((path) => ({ url: at(path) })),
    ...catalogue.map((entry) => ({
      url: at(entry.path),
      lastModified: entry.lastModified,
    })),
  ];
}
