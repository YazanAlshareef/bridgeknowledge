import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CreditsView } from "@/components/photo-credits/CreditsView";
import { CITY_PHOTOS } from "@/lib/city-photos";
import { COUNTRY_PHOTOS } from "@/lib/country-photos";
import { HERO_PHOTO } from "@/lib/hero-photo";

// The same string text-link.tsx writes for Arabic readers.
const AR_OPENS_IN_NEW_TAB = "(يفتح في تبويب جديد)";
const EN_OPENS_IN_NEW_TAB = "(opens in a new tab)";

describe("CreditsView external links in Arabic", () => {
  const html = renderToStaticMarkup(<CreditsView locale="ar" />);
  const externalLinks =
    html.match(/<a [^>]*target="_blank"[^>]*>[\s\S]*?<\/a>/g) ?? [];

  it("renders the external links (licence and original, in table and card)", () => {
    // Two external links per photograph (every city, every country, and the homepage banner), each rendered once in the card list and once in the table.
    const photos =
      Object.keys(CITY_PHOTOS).length +
      Object.keys(COUNTRY_PHOTOS).length +
      [HERO_PHOTO].length;
    expect(externalLinks.length).toBe(4 * photos);
  });

  it("announces every external link in Arabic, never in English", () => {
    for (const link of externalLinks) {
      expect(link, link).toContain(AR_OPENS_IN_NEW_TAB);
      expect(link, link).not.toContain(EN_OPENS_IN_NEW_TAB);
    }
  });
});
