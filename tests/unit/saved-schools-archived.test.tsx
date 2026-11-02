import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SavedSchools } from "@/components/dashboard/SavedSchools";
import type { ShortlistEntry } from "@/server/services/shortlist.service";

const entry = (
  slug: string,
  status: ShortlistEntry["school"]["status"],
): ShortlistEntry => ({
  id: `item-${slug}`,
  note: null,
  addedAt: new Date("2026-11-01"),
  school: {
    id: `id-${slug}`,
    slug,
    name: `School ${slug}`,
    status,
    cityNameEn: "Dublin",
    cityNameAr: "دبلن",
    countryNameEn: "Ireland",
    countryNameAr: "أيرلندا",
    coverImageUrl: null,
    coverImageAlt: null,
  },
  course: null,
  prices:
    status === "published"
      ? [{ currency: "EUR", unit: "per_week", lowestPriceMinor: 20000 }]
      : [],
});

describe("SavedSchools with an archived school", () => {
  const entries = [entry("live", "published"), entry("gone", "archived")];

  it.each([
    ["en", "No longer listed"],
    ["ar", "لم يعد مدرجًا"],
  ] as const)("says so in %s, without a link", (locale, text) => {
    const html = renderToStaticMarkup(
      <SavedSchools entries={entries} locale={locale} />,
    );
    expect(html).toContain(text);
    expect(html).toContain('href="/schools/live"');
    expect(html).not.toContain('href="/schools/gone"');
    expect(html).toContain("School gone"); // the student's data is kept
  });

  it("does not count it, so compare is not offered for one live school", () => {
    const html = renderToStaticMarkup(
      <SavedSchools entries={entries} locale="en" />,
    );
    expect(html).toContain("1 school");
    expect(html).not.toContain('href="/compare"');
  });
});
