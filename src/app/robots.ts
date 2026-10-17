import type { MetadataRoute } from "next";

import { indexingAllowed } from "@/lib/env";

/**
 * robots.txt. The site is PRIVATE until launch: while `SITE_INDEXING` is not
 * exactly `on`, every crawler is told to stay away from everything and no
 * sitemap is offered. `next.config.ts` adds the matching `X-Robots-Tag` header,
 * which also covers pages a crawler reaches without reading this file.
 *
 * Once the switch is on, the public pages are open and the private ones
 * (signed-in areas, the API, the admin area) stay out of search.
 */
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (!indexingAllowed()) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/account/",
        "/admin/",
        "/applications/",
        "/compare",
        "/dashboard",
        "/dev/",
      ],
    },
  };
}
