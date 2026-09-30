/**
 * Reading numbers that an Arabic keyboard typed.
 *
 * A person on an Arabic keyboard can enter Arabic-Indic digits (٠-٩, U+0660 to
 * U+0669) or the Persian forms (۰-۹, U+06F0 to U+06F9). The range fields accept
 * them, because refusing what the person's own keyboard produced is a form that
 * seems broken. Whatever reads the submitted value turns them into Western
 * digits first. Display goes the other way and stays Western (formatMoney).
 */

const ARABIC_INDIC_ZERO = 0x0660;
const PERSIAN_ZERO = 0x06f0;

/** Replace Arabic-Indic and Persian digits with 0-9; leave everything else. */
export function normaliseDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(
      code >= PERSIAN_ZERO ? code - PERSIAN_ZERO : code - ARABIC_INDIC_ZERO,
    );
  });
}

/**
 * A non-negative whole number from a form value, in any of the digit sets, or
 * `null` when the field is empty or is not one. Never NaN, and never 0 for
 * "nothing": an empty field is "no limit", not zero.
 */
export function parseWholeNumber(
  value: string | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  const digits = normaliseDigits(value).trim();
  if (!/^[0-9]+$/.test(digits)) return null;
  const parsed = Number(digits);
  return Number.isSafeInteger(parsed) ? parsed : null;
}
