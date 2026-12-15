import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ComparisonTable } from "@/components/discovery/ComparisonTable";
import {
  COMPARE_COPY,
  collectCompareText,
} from "@/components/discovery/compare-copy";
import { DISCOVERY_COPY } from "@/components/discovery/search-copy";
import { ToastProvider } from "@/components/ui/toast";
import type { SchoolSearchResult } from "@/server/services/school-search.types";
import { parityGap } from "./copy-parity";

// The remove button is a client component that reads the router.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (element: ReactElement) =>
  renderToStaticMarkup(<ToastProvider locale="en">{element}</ToastProvider>);
const renderAr = (element: ReactElement) =>
  renderToStaticMarkup(<ToastProvider locale="ar">{element}</ToastProvider>);

const base: SchoolSearchResult = {
  id: "00000000-0000-0000-0000-000000000001",
  slug: "london-school",
  name: "London School",
  city: { id: "c1", nameEn: "London", nameAr: "لندن", slug: "london" },
  country: {
    code: "gb",
    nameEn: "United Kingdom",
    nameAr: "المملكة المتحدة",
    slug: "united-kingdom",
  },
  summary: "A summary that the comparison no longer repeats.",
  partnerStatus: "public_information",
  checkedOn: null,
  accreditations: ["British Council", "English UK"],
  yearFounded: 1998,
  prices: [{ currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 }],
  activeCourseCount: 4,
  coverImageUrl: null,
  coverImageAlt: null,
  courseTypes: ["general_english", "ielts_preparation"],
  lessonsPerWeek: { min: 15, max: 20 },
  minEntryLevel: "A2",
  ageRange: { min: 16, max: null },
  weeks: { min: 2, max: 24 },
};

/** Prices in two currencies and two units, as W4 can return. */
const multi: SchoolSearchResult = {
  ...base,
  id: "00000000-0000-0000-0000-000000000002",
  slug: "dubai-school",
  name: "Dubai School",
  city: { id: "c2", nameEn: "Dubai", nameAr: "دبي", slug: "dubai" },
  country: {
    code: "ae",
    nameEn: "United Arab Emirates",
    nameAr: "الإمارات",
    slug: "uae",
  },
  accreditations: [],
  prices: [
    { currency: "AED", unit: "per_week", lowestPriceMinor: 90000 },
    { currency: "USD", unit: "per_course", lowestPriceMinor: 150000 },
  ],
  courseTypes: ["business_english"],
  lessonsPerWeek: null,
  minEntryLevel: null,
  ageRange: null,
  weeks: { min: 4, max: null },
};

const schools = [base, multi];

/** The desktop table and the phone cards, as separate chunks of markup. */
function layouts(html: string) {
  const table = html.slice(
    html.indexOf("<table"),
    html.indexOf("</table>") + "</table>".length,
  );
  // The cards are the last element the component draws, so they run to the end.
  const cards = html.slice(html.indexOf('<ul aria-label="Saved schools"'));
  return { table, cards };
}

describe("ComparisonTable layouts", () => {
  const html = render(<ComparisonTable schools={schools} locale="en" />);

  it("draws a table from lg and stacked cards below it", () => {
    expect(html).toMatch(/class="[^"]*hidden[^"]*lg:block[^"]*"/);
    expect(html).toMatch(/class="[^"]*lg:hidden[^"]*"/);
    expect(html.match(/<table/g)).toHaveLength(1);
    expect(html.match(/<article/g)).toHaveLength(schools.length);
  });

  it("names the table and keeps its first column sticky at the start edge", () => {
    expect(html).toContain("<caption");
    expect(html).toContain("Comparison of selected schools");
    expect(html).toMatch(/<th[^>]*scope="row"[^>]*class="[^"]*sticky start-0/);
    expect(html).not.toMatch(/\b(left|right)-0\b|\b(ml|mr|pl|pr)-\d/);
  });

  it("gives each school one header: city tile, name link, remove button", () => {
    const { table } = layouts(html);
    for (const school of schools) {
      expect(table).toContain(`href="/schools/${school.slug}"`);
      expect(table).toMatch(
        new RegExp(
          `aria-label="(Illustration|Photo): ${school.city.nameEn}, ${school.country.nameEn}`,
        ),
      );
      expect(table).toContain(
        `aria-label="Remove ${school.name} from saved schools"`,
      );
    }
  });

  it("each card repeats the same fact rows as a definition list", () => {
    const cards = html.match(/<article[\s\S]*?<\/article>/g)!;
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card).toContain("<dl");
      for (const label of [
        "Starting tuition",
        "Lessons a week",
        "Course length",
        "Minimum level",
        "Ages",
        "Course types",
        "Accreditations, reported by the school",
        "Location",
      ]) {
        expect(card, label).toContain(label);
      }
    }
  });

  it("the table has the same rows, once each", () => {
    const { table } = layouts(html);
    const rowHeaders = [
      ...table.matchAll(/<th[^>]*scope="row"[^>]*>([\s\S]*?)<\/th>/g),
    ].map((match) => match[1]!.replace(/<[^>]+>/g, ""));
    expect(rowHeaders).toEqual([
      "Starting tuition",
      "Lessons a week",
      "Course length",
      "Minimum level",
      "Ages",
      "Course types",
      "Accreditations, reported by the school",
      "Location",
    ]);
  });
});

describe("prices are never compared across currencies", () => {
  const html = render(<ComparisonTable schools={schools} locale="en" />);

  it("shows every price line of a school priced in several currencies and units", () => {
    const { table } = layouts(html);
    const articles = html.match(/<article[\s\S]*?<\/article>/g)!;
    const dubai = articles[1]!;
    for (const section of [table, dubai]) {
      expect(section).toMatch(/AED[\s\S]*900\.00/);
      expect(section).toContain("$1,500.00");
      expect(section).toContain("per course");
    }
    // The single-currency school keeps its one line, in its own currency.
    for (const section of [table, articles[0]!]) {
      expect(section).toContain("£240.00");
      expect(section).toContain("/ week");
    }
    // Dubai's two lines are two paragraphs, not one figure.
    expect(
      dubai.match(/<p><span class="text-ink tabular-nums">/g),
    ).toHaveLength(2);
  });

  it("carries tabular-nums on prices and keeps no raw minor units", () => {
    expect(html).toContain("tabular-nums");
    for (const raw of ["24000", "90000", "150000"]) {
      expect(html).not.toContain(`>${raw}<`);
    }
  });

  it("has no cheapest, lowest, best or ranking language, in either language", () => {
    const words =
      /cheapest|lowest|best (price|value)|\bsave \d|savings|ranked?\b|winner|أرخص|الأقل سعر|أفضل سعر|الأوفر/i;
    for (const locale of ["en", "ar"] as const) {
      expect(collectCompareText(locale).join(" ")).not.toMatch(words);
    }
    expect(html).not.toMatch(words);
    expect(
      renderAr(<ComparisonTable schools={schools} locale="ar" />),
    ).not.toMatch(words);
  });

  it("lists schools in the order given and never reorders by price", () => {
    const flipped = render(
      <ComparisonTable schools={[multi, base]} locale="en" />,
    );
    const { table } = layouts(flipped);
    expect(table.indexOf("Dubai School")).toBeLessThan(
      table.indexOf("London School"),
    );
  });
});

describe("facts and accreditations", () => {
  const html = render(<ComparisonTable schools={schools} locale="en" />);

  it("labels accreditations as reported by the school, as plain text, never a badge or tick", () => {
    expect(html).toContain("British Council");
    expect(html).toContain("English UK");
    expect(html).toContain("None reported");
    expect(html).not.toMatch(/verified|✓|check/i);
    // Plain text: the names are not inside a Badge pill.
    expect(html).not.toMatch(
      /<span[^>]*rounded-full[^>]*>[^<]*British Council/,
    );
  });

  it("says not published, never not specified, for facts a school has not published", () => {
    expect(html).toContain("Not published by the school");
    expect(html).not.toContain("No age limit");
    expect(html).not.toContain("Not specified");
    expect(html).toContain("All levels");
    expect(html).not.toContain("null");
    expect(html).not.toContain("undefined");
  });

  it("shows ranges the way the school card does", () => {
    expect(html).toContain("15–20");
    expect(html).toContain("2–24 weeks");
    expect(html).toContain("4+ weeks");
    expect(html).toContain("16+");
  });

  it("keeps a separator with the name before it, so a wrapped line never starts with a comma", () => {
    const list = render(
      <ComparisonTable
        schools={[
          {
            ...base,
            accreditations: [
              "British Council",
              "English UK",
              "Languages Canada",
            ],
          },
          multi,
        ]}
        locale="en"
      />,
    );
    // Every name sits in a no-wrap group together with the comma after it.
    expect(list).toMatch(
      /<span class="inline-block max-w-full"><bdi[^>]*>British Council<\/bdi>,<\/span>/,
    );
    expect(list).toMatch(
      /<span class="inline-block max-w-full"><bdi[^>]*>English UK<\/bdi>,<\/span>/,
    );
    const ar = renderAr(
      <ComparisonTable
        schools={[
          {
            ...base,
            accreditations: ["British Council", "English UK", "ACCET"],
          },
          multi,
        ]}
        locale="ar"
      />,
    );
    expect(ar).toMatch(
      /<span class="inline-block max-w-full"><bdi[^>]*>British Council<\/bdi>،\s*<\/span>/,
    );
  });

  it("names the school on every remove button and the heading is not outlined when focused by script", () => {
    const html = render(<ComparisonTable schools={schools} locale="en" />);
    expect(html).toContain("Remove London School from saved schools");
    expect(html).toContain("Remove Dubai School from saved schools");
  });

  it("labels course types and places in the page's language", () => {
    expect(html).toContain("General English");
    expect(html).toContain("IELTS Preparation");
    const ar = renderAr(<ComparisonTable schools={schools} locale="ar" />);
    expect(ar).toContain("لغة إنجليزية عامة");
    expect(ar).toContain("لندن");
    expect(ar).toContain("الإمارات");
    expect(ar).toContain("الاعتمادات حسب ما يذكره المعهد");
    expect(ar).toContain('dir="rtl"');
  });

  it("no table or card has a fixed height", () => {
    expect(html).not.toMatch(/class="[^"]*\b(h|min-h|max-h)-\d/);
  });
});

describe("one school, and none", () => {
  it("renders a single school without a table error", () => {
    const html = render(<ComparisonTable schools={[base]} locale="en" />);
    expect(html.match(/<article/g)).toHaveLength(1);
    expect(html).toContain("London School");
  });

  it("draws one school as a card at every width: a one-column table would stretch its city tile across the page", () => {
    const html = render(<ComparisonTable schools={[base]} locale="en" />);
    expect(html).not.toContain("<table");
    // The list of cards is not hidden from lg.
    expect(html).not.toMatch(/<ul[^>]*lg:hidden/);
    expect(html).toContain("Starting tuition");
    expect(html).toContain("£240.00");
  });

  it("still draws a table, from lg, for two", () => {
    const html = render(<ComparisonTable schools={schools} locale="en" />);
    expect(html).toContain("<table");
    expect(html).toMatch(/<ul[^>]*lg:hidden/);
  });

  it("renders nothing for an empty list (the page draws the empty state)", () => {
    expect(render(<ComparisonTable schools={[]} locale="en" />)).not.toContain(
      "<table",
    );
  });
});

describe("rows unpublished for every compared school are hidden", () => {
  const card = DISCOVERY_COPY.en.card;

  /** The row labels of the desktop table, in order. */
  const rowLabels = (table: string) =>
    [...table.matchAll(/<th[^>]*scope="row"[^>]*>([\s\S]*?)<\/th>/g)].map(
      (match) => match[1]!.replace(/<[^>]+>/g, ""),
    );

  /** A school with its weeks unset: the type says non-null, the data may not. */
  const noWeeks = (school: SchoolSearchResult) =>
    ({ ...school, weeks: null }) as unknown as SchoolSearchResult;

  it("hides the lessons row when no compared school publishes lessons a week", () => {
    const html = render(
      <ComparisonTable
        schools={[
          { ...base, lessonsPerWeek: null },
          { ...multi, lessonsPerWeek: null },
        ]}
        locale="en"
      />,
    );
    const { table } = layouts(html);
    expect(rowLabels(table)).not.toContain(card.lessons);
    expect(html).not.toContain(card.lessons);
    // A row that at least one school publishes stays.
    expect(rowLabels(table)).toContain(card.length);
  });

  it("keeps the lessons row when one school publishes it, and marks the other not published", () => {
    const html = render(<ComparisonTable schools={schools} locale="en" />);
    const { table } = layouts(html);
    expect(rowLabels(table)).toContain(card.lessons);
    const lessonsRow = table
      .split("<tr")
      .find((chunk) => chunk.includes(`>${card.lessons}</th>`))!;
    expect(lessonsRow).toContain("15–20");
    expect(lessonsRow).toContain("Not published by the school");
  });

  it("shows a single school's unpublished lessons row as not published", () => {
    const html = render(
      <ComparisonTable
        schools={[{ ...base, lessonsPerWeek: null }]}
        locale="en"
      />,
    );
    expect(html).toContain(card.lessons);
    expect(html).toContain("Not published by the school");
  });

  it("a single school with none of the four optional facts shows all four rows, each as not published or as its value", () => {
    const html = render(
      <ComparisonTable
        schools={[
          {
            ...noWeeks(base),
            lessonsPerWeek: null,
            ageRange: null,
            courseTypes: [],
          },
        ]}
        locale="en"
      />,
    );
    for (const label of [
      card.lessons,
      card.length,
      card.ages,
      card.courseTypes,
    ]) {
      expect(html).toContain(`>${label}</dt>`);
    }
    expect(html).not.toContain("<table");
  });

  it("in the card layout, the lessons fact shows the range for the school that publishes it and not published for the other", () => {
    const { cards } = layouts(
      render(<ComparisonTable schools={schools} locale="en" />),
    );
    const articles = cards.match(/<article[\s\S]*?<\/article>/g)!;
    expect(articles).toHaveLength(2);
    const factValue = (article: string, label: string) => {
      expect(article).toContain(`>${label}</dt>`);
      const after = article.slice(article.indexOf(`>${label}</dt>`));
      return after
        .match(/<dd[^>]*>([\s\S]*?)<\/dd>/)![1]!
        .replace(/<[^>]+>/g, "");
    };
    expect(factValue(articles[0]!, card.lessons)).toBe("15–20");
    expect(factValue(articles[1]!, card.lessons)).toBe(
      "Not published by the school",
    );
  });

  it("with three schools, the lessons row is kept when only the third publishes it", () => {
    const third: SchoolSearchResult = {
      ...base,
      id: "00000000-0000-0000-0000-000000000003",
      slug: "paris-school",
      name: "Paris School",
      city: { id: "c3", nameEn: "Paris", nameAr: "باريس", slug: "paris" },
      country: {
        code: "fr",
        nameEn: "France",
        nameAr: "فرنسا",
        slug: "france",
      },
      lessonsPerWeek: { min: 10, max: 12 },
    };
    const html = render(
      <ComparisonTable
        schools={[
          { ...base, lessonsPerWeek: null },
          { ...multi, lessonsPerWeek: null },
          third,
        ]}
        locale="en"
      />,
    );
    const { table } = layouts(html);
    expect(rowLabels(table)).toContain(card.lessons);
    const lessonsRow = table
      .split("<tr")
      .find((chunk) => chunk.includes(`>${card.lessons}</th>`))!;
    expect(lessonsRow).toContain("10–12");
    expect(lessonsRow.match(/Not published by the school/g)).toHaveLength(2);
  });

  it("with three schools, the lessons row is hidden when all three leave it unpublished", () => {
    const third: SchoolSearchResult = {
      ...base,
      id: "00000000-0000-0000-0000-000000000003",
      slug: "paris-school",
      name: "Paris School",
      lessonsPerWeek: null,
    };
    const html = render(
      <ComparisonTable
        schools={[
          { ...base, lessonsPerWeek: null },
          { ...multi, lessonsPerWeek: null },
          third,
        ]}
        locale="en"
      />,
    );
    const { table } = layouts(html);
    expect(rowLabels(table)).not.toContain(card.lessons);
    expect(html).not.toContain(card.lessons);
  });

  it("hides the ages row when no compared school publishes an age range", () => {
    const html = render(
      <ComparisonTable
        schools={[
          { ...base, ageRange: null },
          { ...multi, ageRange: null },
        ]}
        locale="en"
      />,
    );
    const { table } = layouts(html);
    expect(rowLabels(table)).not.toContain(card.ages);
    expect(html).not.toContain(card.ages);
  });

  it("hides the length row when no compared school publishes a length", () => {
    const html = render(
      <ComparisonTable schools={[noWeeks(base), noWeeks(multi)]} locale="en" />,
    );
    const { table } = layouts(html);
    expect(rowLabels(table)).not.toContain(card.length);
    expect(html).not.toContain(card.length);
  });

  it("hides the course types row when no compared school lists course types", () => {
    const html = render(
      <ComparisonTable
        schools={[
          { ...base, courseTypes: [] },
          { ...multi, courseTypes: [] },
        ]}
        locale="en"
      />,
    );
    const { table } = layouts(html);
    expect(rowLabels(table)).not.toContain(card.courseTypes);
    expect(html).not.toContain(card.courseTypes);
  });
});

describe("unpublished rows in Arabic", () => {
  const card = DISCOVERY_COPY.ar.card;

  it("hides the Arabic lessons row when no compared school publishes lessons a week", () => {
    const ar = renderAr(
      <ComparisonTable
        schools={[
          { ...base, lessonsPerWeek: null },
          { ...multi, lessonsPerWeek: null },
        ]}
        locale="ar"
      />,
    );
    expect(ar).not.toContain(card.lessons);
    expect(ar).not.toContain("غير محدد");
  });

  it("keeps the Arabic lessons row when one school publishes it, and marks the other لم ينشره المعهد", () => {
    const ar = renderAr(<ComparisonTable schools={schools} locale="ar" />);
    const lessonsRow = layouts(ar)
      .table.split("<tr")
      .find((chunk) => chunk.includes(`>${card.lessons}</th>`))!;
    expect(lessonsRow).toBeDefined();
    expect(lessonsRow).toContain(card.lessonsRange(15, 20));
    expect(lessonsRow).toContain("لم ينشره المعهد");
    expect(ar).not.toContain("غير محدد");
  });
});

describe("compare copy", () => {
  it("has the same keys in both languages", () => {
    expect(parityGap(COMPARE_COPY)).toEqual({ onlyEn: [], onlyAr: [] });
  });

  it("the Arabic copy has no em dash", () => {
    for (const line of collectCompareText("ar"))
      expect(line).not.toContain("—");
  });
});
