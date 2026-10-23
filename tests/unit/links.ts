import { expect } from "vitest";

import type { Locale } from "@/lib/locale";
import {
  carriesLanguage,
  localeFromPath,
  stripLocale,
} from "@/lib/locale-path";

/** Every internal address in rendered markup: links and form actions. */
export function internalTargets(html: string): string[] {
  const found: string[] = [];
  for (const m of html.matchAll(/\b(?:href|action)="(\/[^"]*)"/g)) {
    // The markup escapes `&`; the browser reads it back.
    found.push(m[1].replaceAll("&amp;", "&"));
  }
  return found;
}

/**
 * D-0057: in the page's language every link that has an address per language
 * is in that language's address space, and a link that has none (the API, a
 * private area, a file) is left alone. Fails with the offending addresses.
 */
export function expectLinksStayInLanguage(html: string, locale: Locale) {
  const targets = internalTargets(html);
  const wrong = targets.filter((target) => {
    if (target.startsWith("//")) return true;
    const path = target.split(/[?#]/)[0];
    const bare = stripLocale(path);
    if (locale === "ar") {
      return carriesLanguage(bare) && localeFromPath(path) !== "ar";
    }
    return localeFromPath(path) !== null;
  });
  expect(wrong, `links that leave the ${locale} address space`).toEqual([]);
}
