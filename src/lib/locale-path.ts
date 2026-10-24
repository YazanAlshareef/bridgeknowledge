import type { Locale } from "@/lib/locale";

/**
 * Language in the address (D-0057): English keeps every URL, Arabic lives under
 * `/ar`. Pure string functions, shared by the proxy, the server renders, the
 * client components and the sitemap, so the rule is written once.
 */

const PREFIX = "/ar";

/** Areas with no address per language: the cookie decides there. */
const PRIVATE_AREAS = [
  "/dashboard",
  "/account",
  "/applications",
  "/admin",
  "/dev",
];

/** A path ending in one of these is a file, not a page (a slug may hold a dot). */
const FILE_EXTENSION =
  /\.(?:ico|svg|png|jpe?g|gif|webp|avif|txt|xml|json|js|mjs|css|map|woff2?|webmanifest|pdf)$/i;

const underSegment = (path: string, root: string) =>
  path === root || path.startsWith(`${root}/`);

/** `"ar"` for `/ar` and anything under it; null otherwise. Case-sensitive. */
export function localeFromPath(pathname: string): Locale | null {
  return underSegment(pathname, PREFIX) ? "ar" : null;
}

/** The English address of an Arabic one: one `/ar` removed, no more. */
export function stripLocale(pathname: string): string {
  if (!underSegment(pathname, PREFIX)) return pathname;
  return pathname.slice(PREFIX.length) || "/";
}

/**
 * Not a page at all: the API, build files, files and metadata routes. These
 * have exactly one address and are never prefixed, redirected or rewritten.
 */
export function isNonPage(pathname: string): boolean {
  // Metadata routes carry a hash suffix, so those match by prefix.
  return (
    underSegment(pathname, "/api") ||
    underSegment(pathname, "/_next") ||
    /^\/(?:opengraph|twitter)-image/.test(pathname) ||
    FILE_EXTENSION.test(pathname)
  );
}

/**
 * Whether this (unprefixed) path is a page that has an address in each
 * language. False for everything `isNonPage` names, the private areas and the
 * school staff page `/school` (exactly: `/schools` is the catalogue).
 */
export function carriesLanguage(pathname: string): boolean {
  return !isNonPage(pathname) && !isPrivateArea(pathname);
}

/** The signed-in and staff areas: one address each, whatever the language. */
export function isPrivateArea(pathname: string): boolean {
  if (pathname === "/school" || pathname === "/school/") return true;
  return PRIVATE_AREAS.some((root) => underSegment(pathname, root));
}

function splitHref(href: string): { path: string; rest: string } {
  const at = href.search(/[?#]/);
  return at === -1
    ? { path: href, rest: "" }
    : { path: href.slice(0, at), rest: href.slice(at) };
}

/**
 * The address of an internal path in `locale`. Query and fragment are kept.
 * Idempotent. Anything that is not a plain site path (a fragment, a query only,
 * a scheme, `//host`, a relative path), the API and the private areas come back
 * unchanged.
 */
export function localizedHref(href: string, locale: Locale): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const { path, rest } = splitHref(href);
  const bare = stripLocale(path);
  // `/ar//evil.example` would strip to `//evil.example`, a different site.
  if (bare.startsWith("//")) return href;
  if (!carriesLanguage(bare)) return href;

  if (locale === "en") return `${bare}${rest}`;
  return `${bare === "/" ? PREFIX : PREFIX + bare}${rest}`;
}

/** This page's address in the other language (or the same one): for the switch. */
export const localizedPath = localizedHref;

/**
 * The address of the page being read, in `locale`, for a language switch: the
 * path moves, the query and fragment stay, and so does the page's return
 * target. A sign-in page carries `?next=/ar/compare`; switched to English it
 * must carry `?next=/compare`, or the visitor signs in and lands back in the
 * language they just left.
 */
export function localizedAddress(href: string, locale: Locale): string {
  const moved = localizedHref(href, locale);
  const at = moved.indexOf("?");
  if (at === -1 || !carriesLanguage(stripLocale(moved.slice(0, at)))) {
    return moved;
  }
  const hash = moved.indexOf("#", at);
  const query = moved.slice(at + 1, hash === -1 ? undefined : hash);
  const next = query.replace(/(^|&)next=([^&]*)/, (whole, lead, raw) => {
    let target: string;
    try {
      target = decodeURIComponent(raw);
    } catch {
      return whole;
    }
    const there = localizedHref(target, locale);
    return there === target
      ? whole
      : `${lead}next=${encodeURIComponent(there)}`;
  });
  return `${moved.slice(0, at + 1)}${next}${hash === -1 ? "" : moved.slice(hash)}`;
}

/**
 * `alternates.languages` for a page: absolute, the same set from either
 * language's page (so each pair is reciprocal), and `x-default` is English.
 * The query string is dropped: a filtered search is one page.
 */
export function languageAlternates(
  path: string,
  origin: string,
): Record<"en" | "ar" | "x-default", string> {
  const { path: pathname } = splitHref(path);
  const at = (locale: Locale) =>
    new URL(localizedHref(stripLocale(pathname), locale), origin).href;
  return { en: at("en"), ar: at("ar"), "x-default": at("en") };
}
