import type { NextConfig } from "next";

/**
 * Baseline response headers.
 *
 * Content-Security-Policy is deliberately NOT set here: Next.js needs a
 * per-request nonce for inline scripts, so a correct CSP belongs in middleware.
 * It is tracked in docs/TASKS.md rather than added as a broken directive.
 */
const securityHeaders = [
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
