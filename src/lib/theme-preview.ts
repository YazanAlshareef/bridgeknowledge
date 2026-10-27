/**
 * The v2 palette preview switch (docs/design/V2_DIRECTION.md).
 *
 * `?theme=a` or `?theme=b` on any page stores the choice in a cookie
 * (src/proxy.ts) and `?theme=off` clears it; the root layout puts the cookie
 * on <html data-bk-theme>. Without the cookie nothing changes: no attribute,
 * no override. REMOVAL: delete this file, src/app/theme-v2.css, the import and
 * attribute in layout.tsx and the `theme` block in proxy.ts.
 */
export const THEME_COOKIE = "bk_theme";
export const THEMES = ["a", "b"] as const;
export type PreviewTheme = (typeof THEMES)[number];

/** A stored cookie value, or null when it is absent or not a known palette. */
export function themeFromCookie(
  value: string | null | undefined,
): PreviewTheme | null {
  return THEMES.find((theme) => theme === value) ?? null;
}

/** What a `?theme=` value asks for: a palette, "off" to clear, or null to ignore. */
export function themeFromQuery(
  value: string | null | undefined,
): PreviewTheme | "off" | null {
  if (value === "off") return "off";
  return themeFromCookie(value);
}
