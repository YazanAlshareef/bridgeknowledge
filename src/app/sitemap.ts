import type { MetadataRoute } from "next";

import { publicEnv } from "@/lib/env";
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

export default async function buildSitemap(): Promise<MetadataRoute.Sitemap> {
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
