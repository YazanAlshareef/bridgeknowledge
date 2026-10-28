import { createHash, timingSafeEqual } from "node:crypto";

import type { AccessGate } from "@/lib/env";

/**
 * The production access gate (D-0053): HTTP Basic auth with a shared code.
 *
 * Pure: takes a standard `Request` and the gate setting, returns the refusal
 * or `null` to let the request through. `src/proxy.ts` calls it first.
 *
 * Not for the long run: it is a lock on the front door until launch, shared by
 * the few people who know the code. It does not replace sign-in.
 */

/** Calls the scheduler makes without a browser; the route checks its own secret. */
const EXEMPT_PATHS = new Set(["/api/v1/internal/worker/tick"]);

const NO_STORE = { "cache-control": "no-store" };

export function checkAccess(
  request: Request,
  gate: AccessGate,
): Response | null {
  if (gate.mode === "off") return null;
  if (EXEMPT_PATHS.has(new URL(request.url).pathname)) return null;

  if (gate.mode === "closed") {
    // No usable code is configured: nobody gets in, and nothing says why.
    return new Response("This site is private and not open yet.", {
      status: 503,
      headers: { ...NO_STORE, "content-type": "text/plain; charset=utf-8" },
    });
  }

  const offered = offeredCode(request);
  if (offered !== null && sameCode(offered, gate.code)) return null;
  return new Response("This site is private.", {
    status: 401,
    headers: {
      ...NO_STORE,
      "content-type": "text/plain; charset=utf-8",
      "www-authenticate":
        'Basic realm="Bridge Knowledge (private)", charset="UTF-8"',
    },
  });
}

/** The password of a Basic header, or null when there is none or it is malformed. */
function offeredCode(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Basic\s+([A-Za-z0-9+/]+=*)\s*$/i.exec(header);
  if (!match) return null;
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  const colon = decoded.indexOf(":");
  return colon === -1 ? null : decoded.slice(colon + 1);
}

/** Hashes first so both sides are 32 bytes and the comparison time does not depend on what was typed. */
function sameCode(offered: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(offered), digest(expected));
}
