/**
 * Shared parsing for the design-token tests.
 *
 * Both token tests read colours out of `src/app/globals.css`. They used to
 * recognise only `#rrggbb`, which meant a colour token written any other way
 * (`rgb(...)`, `oklch(...)`, `#abc`) silently escaped BOTH the contrast test
 * and the sync test: it was never measured and never compared with tokens.ts.
 * Here anything that is a colour token must be a hex literal this file can
 * read, or the test run fails and says which token.
 */

/** Token families that are not colours. */
const NON_COLOUR = /^--bk-((space|radius|shadow|duration|ease)-|flip$)/;
/** Legacy names that are `var()` references to a colour, not colours. */
const LEGACY_REFERENCE = /^--bk-primary(-|$)/;

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * Expand a hex literal to lowercase `#rrggbb`, or `#rrggbbaa` when it is not
 * fully opaque. Returns null when `value` is not hex at all.
 */
export function normaliseHex(value: string): string | null {
  const trimmed = value.trim();
  if (!HEX.test(trimmed)) return null;
  let digits = trimmed.slice(1).toLowerCase();
  if (digits.length <= 4) {
    digits = [...digits].map((c) => c + c).join("");
  }
  if (digits.length === 8 && digits.endsWith("ff")) digits = digits.slice(0, 6);
  return `#${digits}`;
}

/**
 * The colour tokens declared in a CSS block, as `{ "--bk-name": "#rrggbb" }`.
 *
 * Skipped, because they are not colour values: the non-colour families
 * (space, radius, shadow, duration, ease), the legacy `--bk-primary*`
 * references, and any `var(...)` reference such as `--bk-focus`. Every other
 * `--bk-*` declaration must be a hex literal; anything else throws, naming the
 * token, so a new colour syntax cannot slip past the tests.
 */
export function colourTokens(body: string): Record<string, string> {
  const clean = body.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: Record<string, string> = {};
  for (const [, name, raw] of clean.matchAll(
    /(--bk-[a-z0-9-]+):\s*([^;]+);/g,
  )) {
    if (NON_COLOUR.test(name) || LEGACY_REFERENCE.test(name)) continue;
    const value = raw.trim();
    if (value.startsWith("var(")) continue;
    const hex = normaliseHex(value);
    if (hex === null) {
      throw new Error(
        `${name}: "${value}" is not a hex colour. Colour tokens must be #rgb, #rgba, #rrggbb or #rrggbbaa so the contrast and sync tests can read them.`,
      );
    }
    out[name] = hex;
  }
  return out;
}
