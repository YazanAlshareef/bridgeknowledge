import { isIP } from "node:net";

/** Longer than any IPv6 address (45). A header can be any length; a limiter key must not be. */
const MAX_ADDRESS = 64;

/**
 * The client's address, as reported by the hosting platform, or null.
 *
 * Only trustworthy behind a proxy that sets these headers itself and
 * overwrites whatever the client sent (Vercel does, for both). Deployed
 * anywhere else, a client can put any value here, so treat the result as a
 * rate-limit key, never as an identity.
 *
 * A loopback address counts as unknown. Next's own server fills
 * `x-forwarded-for` from the socket, so a local run reports 127.0.0.1 rather
 * than nothing; every local registration then shared one rate-limit bucket
 * and the e2e suite locked itself out. A loopback address is never a remote
 * client, so there is nothing meaningful to count by.
 */
export function clientIp(request: Request): string | null {
  const found = rawClientIp(request);
  // Only a real address is a rate-limit key: anything else a client can invent
  // would make a new bucket per request.
  return found && isIP(found) !== 0 ? found : null;
}

function rawClientIp(request: Request): string | null {
  const realIp = request.headers.get("x-real-ip")?.trim().slice(0, MAX_ADDRESS);
  if (realIp && !isLoopback(realIp)) return realIp;

  // The first entry is the original client; later ones are proxies.
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim()
    .slice(0, MAX_ADDRESS);
  if (forwarded && !isLoopback(forwarded)) return forwarded;

  return null;
}

function isLoopback(address: string): boolean {
  const ip = address.toLowerCase().replace(/^::ffff:/, "");
  return ip === "::1" || /^127\.\d+\.\d+\.\d+$/.test(ip);
}
