import type { NextConfig } from "next";

/**
 * Baseline response headers.
 *
 * Content-Security-Policy is deliberately NOT set here: Next.js needs a
 * per-request nonce for inline scripts, so it is set per request in
 * `src/proxy.ts`.
 */
const securityHeaders = [
  // Browsers that have loaded the site once refuse plain HTTP for two years.
  // Ignored over http://localhost. No `preload`: that is a one-way listing the
  // owner should choose once the domain is final.
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  // Stop the browser MIME-sniffing a response into something executable.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Never leak a full URL (which may carry identifiers) to a third-party site.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Clickjacking protection for browsers predating frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  // Nothing here needs camera, microphone or geolocation.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
];

const nextConfig: NextConfig = {
  // Do not advertise the framework and version to an attacker.
  poweredByHeader: false,

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
