import type { MetadataRoute } from "next";

import { indexingAllowed, publicEnv } from "@/lib/env";

/**
 * robots.txt. The site is PRIVATE until launch: while `SITE_INDEXING` is not
 * exactly `on`, every crawler is told to stay away from everything and no
 * sitemap is offered. `next.config.ts` adds the matching `X-Robots-Tag` header,
 * which also covers pages a crawler reaches without reading this file.
 *
 * Once the switch is on, the public catalogue is open; the API, the signed-in
 * pages and the account forms are not. This is a request, not a lock: access
 * is enforced on the server (`docs/SECURITY.md`), and the signed-in pages also
 * carry `noindex`.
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
        "/login",
        "/register",
        // The school staff page, exactly. Not "/school": rules match by
        // prefix, so that would also hide "/schools", the whole catalogue.
        "/school$",
      ],
    },
    sitemap: new URL("/sitemap.xml", publicEnv.NEXT_PUBLIC_APP_URL).href,
  };
}
