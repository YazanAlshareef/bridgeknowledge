/**
 * The client's address, as reported by the hosting platform, or null.
 *
 * Only trustworthy behind a proxy that sets these headers itself and
 * overwrites whatever the client sent (Vercel does, for both). Deployed
 * anywhere else, a client can put any value here, so treat the result as a
 * rate-limit key, never as an identity. On a direct local connection neither
 * header is present and this returns null.
 */
export function clientIp(request: Request): string | null {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  // The first entry is the original client; later ones are proxies.
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  return forwarded || null;
}
