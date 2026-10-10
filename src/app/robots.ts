import type { MetadataRoute } from "next";

import { publicEnv } from "@/lib/env";

/**
 * What crawlers may fetch. The public catalogue is open; the API, the signed-in
 * pages and the account forms are not. This is a request, not a lock: access
 * is enforced on the server (`docs/SECURITY.md`), and the signed-in pages also
 * carry `noindex`.
 */
export default function robots(): MetadataRoute.Robots {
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
