/** Joins class names, dropping falsy values. Keeps conditional classes tidy. */
export function cn(
  ...values: Array<string | false | null | undefined>
): string {
  return values.filter(Boolean).join(" ");
}
