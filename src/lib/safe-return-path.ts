/**
 * A made-up origin to resolve candidates against. `.invalid` is reserved
 * (RFC 2606), so no real site can share it.
 */
const SENTINEL_ORIGIN = "https://return-path.invalid";

/**
 * Only ever an internal path.
 *
 * Anything that redirects to a caller-supplied location (`?next=` after
 * sign-in, `returnTo` after a language switch) must refuse every way of
 * leaving the site, or the site becomes an open redirect that lends its
 * trusted domain to a phishing link.
 *
 * The candidate is parsed with the WHATWG URL parser (the one browsers use)
 * rather than matched against a list of bad prefixes. A prefix list missed
 * that browsers delete tab, CR and LF before reading a URL, so "/\t/evil"
 * became "//evil"; it had already missed backslashes once. Letting the real
 * parser decide the origin closes the whole class: if it does not resolve
 * to our own origin, it is refused.
 *
 * Both the candidate and the normalised result are checked, because
 * normalising can itself produce "//" (see the dot-segment note below).
 * The returned path is the parser's normalised form, so it never contains a
 * raw control character that would make the `Location` header invalid.
 */
export function safeReturnPath(
  candidate: string | undefined,
  fallback = "/",
): string {
  // Relative paths ("dashboard") and schemes ("javascript:") are refused up
  // front: only an absolute path is a return path.
  if (!candidate || !candidate.startsWith("/")) return fallback;

  let url: URL;
  try {
    url = new URL(candidate, SENTINEL_ORIGIN);
  } catch {
    return fallback;
  }

  if (url.origin !== SENTINEL_ORIGIN) return fallback;

  const path = `${url.pathname}${url.search}${url.hash}`;

  // Check the OUTPUT too. The parser removes dot segments, and that can
  // turn "/..//evil.example" (our origin, as input) into "//evil.example"
  // (someone else's, as output). A path is returned only if it resolves back
  // to our own origin exactly as it will be sent.
  if (new URL(path, SENTINEL_ORIGIN).origin !== SENTINEL_ORIGIN) {
    return fallback;
  }
  return path;
}
