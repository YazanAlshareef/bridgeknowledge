/**
 * Only ever an internal path.
 *
 * Anything that redirects to a caller-supplied location (`?next=` after
 * sign-in, `returnTo` after a language switch) must refuse absolute URLs and
 * protocol-relative `//evil.example` — otherwise the site becomes an open
 * redirect that lends its trusted domain to a phishing link.
 */
export function safeReturnPath(
  candidate: string | undefined,
  fallback = "/",
): string {
  if (candidate && candidate.startsWith("/") && !candidate.startsWith("//")) {
    // A backslash is treated as a slash by some browsers, so "/\evil.example"
    // is the same escape as "//evil.example".
    if (candidate.startsWith("/\\")) return fallback;
    return candidate;
  }
  return fallback;
}
