/**
 * The admin area on its own address (D-0074).
 *
 * One deployment answers two host names. The admin host serves the admin
 * pages and the admin API; the public host serves everything else and answers
 * 404 for the admin paths, so a visitor of the public site never meets the
 * admin sign-in. With no admin host configured nothing is split, which keeps
 * local development, tests and preview deployments as they were.
 *
 * This is routing, not the lock. Both names point at the same deployment, and
 * the admin area is protected by the administrator's password and second
 * factor (D-0052), checked on the server for every request, whichever host it
 * arrives on.
 *
 * Pure: takes the request's host and path and returns what the proxy should do.
 * `src/proxy.ts` turns the answer into a response.
 */

export type HostRoute =
  /** Carry on as usual. */
  | { kind: "pass"; adminHost: boolean }
  /** An admin page asked for on the public host: render the site's 404. */
  | { kind: "not-found-page" }
  /** An admin API route asked for on the public host. */
  | { kind: "not-found-api" }
  /** Send the visitor elsewhere (absolute or path-only location). */
  | { kind: "redirect"; location: string }
  /** robots.txt on the admin host: nothing here is for search engines. */
  | { kind: "robots-disallow" };

/** Where an administrator lands at the root of the admin host. */
export const ADMIN_HOME = "/admin/claims";

const ADMIN_PAGE = /^\/admin(?:\/|$)/;
const ADMIN_API = /^\/api\/v1\/admin(?:-auth)?(?:\/|$)/;

export function routeForHost(input: {
  /** The request's Host header (may carry a port). */
  host: string | null;
  /** `nextUrl.pathname`, as received (may be percent-encoded). */
  pathname: string;
  /** `nextUrl.search`, including the leading `?`, or "". */
  search: string;
  /** From `adminHosts()`. Empty means the site is not split. */
  adminHosts: readonly string[];
  /** NEXT_PUBLIC_APP_URL: where public pages live. */
  publicOrigin: string;
}): HostRoute {
  if (input.adminHosts.length === 0) return { kind: "pass", adminHost: false };

  const host = normaliseHost(input.host);
  const path = decodedPath(input.pathname);
  const onAdminHost = host !== null && input.adminHosts.includes(host);

  if (!onAdminHost) {
    if (ADMIN_API.test(path)) return { kind: "not-found-api" };
    if (ADMIN_PAGE.test(path)) return { kind: "not-found-page" };
    return { kind: "pass", adminHost: false };
  }

  if (path === "/") return { kind: "redirect", location: ADMIN_HOME };
  if (path === "/robots.txt") return { kind: "robots-disallow" };
  if (
    ADMIN_PAGE.test(path) ||
    path.startsWith("/api/") ||
    path.startsWith("/_next/") ||
    // A file (an icon, a photo, the sitemap): serve it here rather than bounce it.
    /\.[a-z0-9]+$/i.test(path)
  ) {
    return { kind: "pass", adminHost: true };
  }

  // A public page asked for on the admin host (a link in the shared header,
  // say): send it to the public site, when that is a different address.
  const publicHost = hostOf(input.publicOrigin);
  if (publicHost && !input.adminHosts.includes(publicHost)) {
    const target = new URL(input.pathname + input.search, input.publicOrigin);
    return { kind: "redirect", location: target.href };
  }
  return { kind: "pass", adminHost: true };
}

function normaliseHost(host: string | null): string | null {
  if (!host) return null;
  const bare = host
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
  return bare.length > 0 ? bare : null;
}

function hostOf(origin: string): string | null {
  try {
    return normaliseHost(new URL(origin).host);
  } catch {
    return null;
  }
}

/**
 * The path as the router will see it. `/%61dmin` must not slip past the
 * public host's 404; a malformed escape is matched as written.
 */
function decodedPath(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}
