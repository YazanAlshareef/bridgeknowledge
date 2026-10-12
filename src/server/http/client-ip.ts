import { isIP } from "node:net";

/** Longer than any IPv6 address (45). A header can be any length; a limiter key must not be. */
const MAX_ADDRESS = 64;

/**
 * The client's address as a rate-limit key, or null.
 *
 * Only trustworthy behind a proxy that sets these headers itself and
 * overwrites whatever the client sent (Vercel does, for both). Deployed
 * anywhere else, a client can put any value here, so treat the result as a
 * rate-limit key, never as an identity.
 *
 * One client must always map to one key. An address has many spellings
 * (`2001:db8::1`, `2001:DB8:0::1`, `fe80::1%eth0`), and an owner of an IPv6
 * network holds billions of addresses, so a key that varies with either would
 * hand an attacker a fresh rate-limit bucket per request. The key is therefore
 * canonical: the zone is dropped, IPv4-mapped IPv6 becomes IPv4, and an IPv6
 * address is reduced to its /64 (the smallest block an ISP gives one
 * customer), written in one fixed form.
 *
 * A loopback address counts as unknown. Next's own server fills
 * `x-forwarded-for` from the socket, so a local run reports 127.0.0.1 rather
 * than nothing; every local registration then shared one rate-limit bucket
 * and the e2e suite locked itself out. A loopback address is never a remote
 * client, so there is nothing meaningful to count by.
 */
export function clientIp(request: Request): string | null {
  const found = firstHeaderAddress(request);
  return found ? canonicalKey(found) : null;
}

/** The candidate address, before it is checked: x-real-ip, else the original client in x-forwarded-for. */
function firstHeaderAddress(request: Request): string | null {
  const realIp = request.headers.get("x-real-ip")?.trim().slice(0, MAX_ADDRESS);
  if (realIp && !isLoopbackText(realIp)) return realIp;

  // The first entry is the original client; later ones are proxies.
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim()
    .slice(0, MAX_ADDRESS);
  if (forwarded && !isLoopbackText(forwarded)) return forwarded;

  return null;
}

/** A cheap pre-check so a plain loopback never reaches the parser. */
function isLoopbackText(address: string): boolean {
  const ip = address.toLowerCase().replace(/^::ffff:/, "");
  return ip === "::1" || /^127\.\d+\.\d+\.\d+$/.test(ip);
}

function canonicalKey(address: string): string | null {
  let ip = address.toLowerCase();
  const zone = ip.indexOf("%");
  if (zone !== -1) ip = ip.slice(0, zone);

  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) ip = mapped[1]!;

  const kind = isIP(ip);
  if (kind === 4) return /^127\./.test(ip) ? null : ip;
  if (kind !== 6) return null;

  const groups = expandIpv6(ip);
  // ::1 and its other spellings (0:0:0:0:0:0:0:1, ::0001, ...).
  if (groups.slice(0, 7).every((g) => g === "0") && groups[7] === "1") {
    return null;
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/** Eight groups of lowercase hex without leading zeros. Input is a valid IPv6 address with no zone. */
function expandIpv6(ip: string): string[] {
  let text = ip;
  // A dotted tail (::ffff:1.2.3.4 style, but not only that) is two hex groups.
  const dotted = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number) as [
      number,
      number,
      number,
      number,
    ];
    text =
      text.slice(0, text.length - dotted[0].length) +
      `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }

  const [head = "", tail] = text.split("::");
  const front = head ? head.split(":") : [];
  const back = tail ? tail.split(":") : [];
  const fill =
    tail === undefined ? 0 : Math.max(0, 8 - front.length - back.length);
  return [...front, ...Array<string>(fill).fill("0"), ...back].map((group) =>
    parseInt(group, 16).toString(16),
  );
}
