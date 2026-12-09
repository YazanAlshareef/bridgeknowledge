import type { Locale } from "@/lib/locale";

/**
 * One line under the sign-in heading that says why the visitor was sent here.
 * The key is chosen by `loginContext` from a fixed allow-list of destinations;
 * the `next` value itself is never put on the page.
 */
export const LOGIN_CONTEXT = {
  en: {
    compare: "Sign in to see the schools you saved and compare them.",
  },
  ar: {
    compare: "سجّل دخولك لعرض المعاهد المحفوظة ومقارنتها.",
  },
} satisfies Record<Locale, Record<string, string>>;

/** `/compare`, with or without a query, a sub-path or a fragment: not `/comparison`. */
const COMPARE = /^\/compare(?:[/?#]|$)/;

/** The context line for a (safe) return path, or undefined when it has none. */
export function loginContext(next: string, locale: Locale): string | undefined {
  return COMPARE.test(next) ? LOGIN_CONTEXT[locale].compare : undefined;
}
