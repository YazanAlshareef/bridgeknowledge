import { clientIp } from "@/server/http/client-ip";
import { consumeAttempt, type RateLimit } from "@/server/security/rate-limit";

/**
 * Limits for an endpoint anyone may call, in two layers (D-0038 review):
 *  - per client address, when the platform reports a real one;
 *  - a cap for the whole endpoint, which holds when no address is available
 *    or a client rotates its headers. Without it, a missing or spoofed address
 *    meant no limit at all, on endpoints that write to the activity log and may
 *    reach a paid model.
 */
export async function limitPublic(
  request: Request,
  name: string,
  perAddress: RateLimit,
  wholeEndpoint: RateLimit,
): Promise<void> {
  const ip = clientIp(request);
  if (ip) await consumeAttempt(`${name}:${ip}`, perAddress);
  await consumeAttempt(`${name}:all`, wholeEndpoint);
}
