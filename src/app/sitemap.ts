import type { MetadataRoute } from "next";

import { publicEnv } from "@/lib/env";
import { localizedSitemapEntries } from "@/lib/sitemap-entries";
import { SitemapService } from "@/server/services/sitemap.service";

/** Reads the live catalogue, so it cannot be built ahead of a request. */
export const dynamic = "force-dynamic";

const sitemap = new SitemapService();

/** Pages with fixed addresses that a visitor can reach without an account (English paths: each is listed in both languages). */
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
  const catalogue = await sitemap.catalogueEntries();

  return localizedSitemapEntries(
    [...STATIC_PATHS.map((path) => ({ path })), ...catalogue],
    publicEnv.NEXT_PUBLIC_APP_URL,
  );
}
