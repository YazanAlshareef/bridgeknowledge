import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CatalogueStrip } from "@/components/home/CatalogueStrip";
import { ClosingCta } from "@/components/home/ClosingCta";
import { CourseTypeList } from "@/components/home/CourseTypeList";
import { DestinationExplorer } from "@/components/home/DestinationExplorer";
import { FinderSection } from "@/components/home/FinderSection";
import { GuidedFinder } from "@/components/home/GuidedFinder";
import { Hero } from "@/components/home/Hero";
import { HERO_PHOTO } from "@/lib/hero-photo";
import { HowItWorks } from "@/components/home/HowItWorks";
import { WhySection } from "@/components/home/WhySection";
import { FINDER_COPY } from "@/components/home/finder-copy";
import { HOME_COPY } from "@/components/home/home-copy";
import { ContourPattern } from "@/components/ui/contour-pattern";
import type { Locale } from "@/lib/locale";
import type { DestinationsResult } from "@/server/services/destinations.types";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

// The finder reads the router, which only exists in a mounted app.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);
const escaped = (text: string) => text.replaceAll("'", "&#x27;");

const catalogue: DestinationsResult = {
  countries: [
    {
      code: "gb",
      slug: "united-kingdom",
      nameEn: "United Kingdom",
      nameAr: "المملكة المتحدة",
      schoolCount: 4,
      currencies: ["GBP", "SAR"],
      cities: [
        {
          id: "c1",
          slug: "london",
          nameEn: "London",
          nameAr: "لندن",
          schoolCount: 3,
        },
        {
          id: "c2",
          slug: "oxford",
          nameEn: "Oxford",
          nameAr: null,
          schoolCount: 1,
        },
      ],
    },
    {
      code: "ie",
      slug: "ireland",
      nameEn: "Ireland",
      nameAr: "أيرلندا",
      schoolCount: 2,
      currencies: ["EUR"],
      cities: [
        {
          id: "c3",
          slug: "dublin",
          nameEn: "Dublin",
          nameAr: "دبلن",
          schoolCount: 2,
        },
      ],
    },
  ],
  currencies: ["EUR", "GBP"],
  courseTypes: ["general_english", "ielts_preparation", "business_english"],
};

const school: SchoolSearchResult = {
  id: "s1",
  slug: "thames-school",
  name: "Thames School",
  city: { id: "c1", nameEn: "London", nameAr: "لندن", slug: "london" },
  country: {
    code: "gb",
    nameEn: "United Kingdom",
    nameAr: "المملكة المتحدة",
    slug: "united-kingdom",
  },
  summary: null,
  partnerStatus: "public_information",
  checkedOn: null,
  accreditations: [],
  yearFounded: null,
  prices: [{ currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 }],
  activeCourseCount: 2,
  coverImageUrl: null,
  coverImageAlt: null,
  courseTypes: ["general_english"],
  lessonsPerWeek: null,
  minEntryLevel: null,
  ageRange: null,
  weeks: { min: 1, max: null },
};

const LOCALES: Locale[] = ["en", "ar"];

describe("Hero", () => {
  it.each(LOCALES)(
    "has exactly one h1 and the search question (%s)",
    (locale) => {
      const html = render(<Hero locale={locale} catalogue={catalogue} />);
      expect(html.match(/<h1[ >]/g)).toHaveLength(1);
      // The headline's words are wrapped for the mask reveal (MaskedHeading),
      // so the title is found in the heading's text, not as one run of markup.
      const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
      expect(h1.replace(/<[^>]+>/g, "")).toBe(escaped(HOME_COPY[locale].title));
      expect(html).toContain(escaped(HOME_COPY[locale].searchLegend));
    },
  );

  it("keeps the words the end-to-end tests find the page by", () => {
    expect(HOME_COPY.en.title).toContain("Study English abroad");
    expect(HOME_COPY.ar.title).toContain("ادرس الإنجليزي");
  });

  it("is an ink band with a decorative, aria-hidden contour and no canvas", () => {
    const html = render(<Hero locale="en" catalogue={catalogue} />);
    expect(html).toContain("bg-band");
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html).not.toContain("<canvas");
  });

  it.each(LOCALES)(
    "has a real photograph behind it, described, labelled and credited (%s)",
    (locale) => {
      const html = render(<Hero locale={locale} catalogue={catalogue} />);
      expect(html).toMatch(
        /<img[^>]*src="\/photos\/hero\/thames-sunrise-1920\.webp"/,
      );
      expect(html).toContain("thames-sunrise-1280.webp 1200w");
      expect(html).toMatch(/<img[^>]*fetchPriority="high"/);
      expect(html).toContain(HERO_PHOTO.alt[locale]);
      expect(html).toContain(HERO_PHOTO.label[locale]);
      expect(html).toContain(HERO_PHOTO.author);
      expect(html).toMatch(/<a[^>]*href="\/photo-credits"/);
      // Tinted, so the words stay readable (measured in hero-photo.test.tsx).
      expect(html).toContain("bg-hero-scrim");
    },
  );

  it("is a plain GET form to /schools using the API's parameter names", () => {
    const html = render(<Hero locale="en" catalogue={catalogue} />);
    expect(html).toMatch(/<form[^>]*action="\/schools"[^>]*method="get"/);
    expect(html).toContain('name="country"');
    expect(html).toContain('name="courseType"');
    expect(html).toContain('name="name"');
    // Options are the catalogue's, nothing more.
    expect(html).toContain('<option value="gb">United Kingdom</option>');
    expect(html).toContain('<option value="ie">Ireland</option>');
    expect(html).toContain('<option value="ielts_preparation">');
    expect(html).not.toContain('value="toefl_preparation"');
    // The light panel resets the focus ring inside the band.
    expect(html).toMatch(/<form[^>]*data-surface/);
    // The finder is reached from here.
    expect(html).toContain('href="#finder"');
  });

  it("uses no legacy token names", () => {
    const html = render(<Hero locale="en" catalogue={catalogue} />);
    for (const legacy of [
      "bg-primary",
      "border-border-subtle",
      "rounded-token",
      "text-ink-inverted",
      "bg-surface-raised",
    ]) {
      expect(html).not.toContain(legacy);
    }
  });
});

describe("ContourPattern", () => {
  const draw = (seed: string) =>
    render(<ContourPattern seed={seed} variant="hero" />);

  it("is deterministic per seed and differs between seeds", () => {
    expect(draw("a")).toBe(draw("a"));
    expect(draw("a")).not.toBe(draw("b"));
  });
});

describe("CatalogueStrip", () => {
  it("shows counts computed from the catalogue, in a labelled section", () => {
    const html = render(<CatalogueStrip locale="en" catalogue={catalogue} />);
    expect(html).toContain("The catalogue today");
    // 4 + 2 schools, 2 destinations, 3 cities, 3 course types.
    const values = [...html.matchAll(/<dd[^>]*>(\d+)<\/dd>/g)].map((m) => m[1]);
    expect(values).toEqual(["6", "2", "3", "3"]);
    expect(html).toContain("tabular-nums");
  });

  it("renders nothing rather than zeros when no school is listed", () => {
    expect(
      render(
        <CatalogueStrip
          locale="en"
          catalogue={{ countries: [], currencies: [], courseTypes: [] }}
        />,
      ),
    ).toBe("");
  });
});

describe("HowItWorks (journey band)", () => {
  it.each(LOCALES)(
    "keeps the heading and nine numbered stages (%s)",
    (locale) => {
      const html = render(<HowItWorks locale={locale} />);
      expect(html).toContain(escaped(HOME_COPY[locale].journeyTitle));
      expect(html.match(/<li[ >]/g)).toHaveLength(9);
      expect(html).toContain(">01<");
      expect(html).toContain(">09<");
      expect(html).toContain("bg-band");
    },
  );

  it("names the region by its heading", () => {
    expect(HOME_COPY.en.journeyTitle).toBe("What happens after you choose");
    expect(render(<HowItWorks locale="en" />)).toContain(
      'aria-labelledby="journey-heading"',
    );
  });
});

describe("DestinationExplorer", () => {
  const explorer = (locale: Locale = "en") =>
    render(
      <DestinationExplorer
        locale={locale}
        countries={catalogue.countries}
        selected={catalogue.countries[0]!}
        schools={[school]}
      />,
    );

  it("announces a country pill with its count as a phrase", () => {
    const html = explorer();
    expect(html).toContain('aria-label="Ireland, 2 schools"');
    expect(html).toMatch(/aria-hidden="true"[^>]*>2<\/span>/);
    expect(explorer("ar")).toContain("أيرلندا، معهدان");
  });

  it("marks the chosen country and links the others by URL", () => {
    const html = explorer();
    expect(html).toContain('aria-label="Countries"');
    expect(html).toContain('href="/?destination=ie#destinations"');
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
  });

  it("draws one labelled city card per city, linked to that city's schools", () => {
    const html = explorer();
    expect(html).toContain('href="/schools?country=gb&amp;city=london"');
    // The picture is hidden from assistive technology, and the link is named
    // for the city instead ("London, United Kingdom, 3 schools").
    expect(html).toMatch(/<div aria-hidden="true"><div role="img"/);
    expect(html).toContain("London, United Kingdom, </span>3 schools");
    expect(html).toContain("Photo: London, United Kingdom.");
    expect(html).toContain("Photo: Oxford, United Kingdom.");
    expect(html).toContain("3 schools");
    expect(html).toContain("1 school<");
  });

  it("shows the school's own price in its own currency", () => {
    const html = explorer();
    expect(html).toContain("Thames School");
    expect(html).toContain("240.00");
    expect(html).toContain("£");
  });

  it("counts schools with Arabic grammar", () => {
    const html = explorer("ar");
    expect(html).toContain("3 معاهد");
    expect(html).toContain("معهد واحد");
  });

  it("ends with a link named for the country", () => {
    expect(explorer()).toContain("View all 4 schools in United Kingdom");
  });
});

describe("CourseTypeList", () => {
  it("is a list with one linked row per offered type", () => {
    const html = render(
      <CourseTypeList locale="en" courseTypes={catalogue.courseTypes} />,
    );
    expect(html.match(/<li[ >]/g)).toHaveLength(3);
    expect(html).toContain('href="/schools?courseType=ielts_preparation"');
    expect(html).toContain('aria-labelledby="course-types-heading"');
  });

  it("renders nothing for an empty catalogue", () => {
    expect(render(<CourseTypeList locale="en" courseTypes={[]} />)).toBe("");
  });
});

describe("WhySection, ClosingCta", () => {
  it.each(LOCALES)("render their copy (%s)", (locale) => {
    const why = render(<WhySection locale={locale} />);
    expect(why.match(/<li[ >]/g)).toHaveLength(HOME_COPY[locale].why.length);
    const cta = render(<ClosingCta locale={locale} />);
    expect(cta).toContain('href="/register"');
    expect(cta).toContain('href="/schools"');
  });
});

describe("FinderSection and GuidedFinder", () => {
  it("server-renders the first question as a real GET form, so it works without script", () => {
    const html = render(<FinderSection locale="en" catalogue={catalogue} />);
    expect(html).toContain('id="finder"');
    expect(html).toMatch(/<form[^>]*action="\/schools"[^>]*method="get"/);
    expect(html).toContain("What do you want to study?");
    // Radios carry the API's own parameter name and the catalogue's values.
    expect(html).toMatch(
      /<input type="radio"[^>]*name="courseType"[^>]*value=""/,
    );
    expect(html).toMatch(
      /<input type="radio"[^>]*name="courseType"[^>]*value="ielts_preparation"/,
    );
    // Before hydration the one working action is the native submit.
    expect(html).toContain("Show my schools");
    expect(html).not.toContain("<noscript>");
    // The progress row holds its height but is invisible and hidden.
    expect(html).toMatch(/class="[^"]*invisible[^"]*"[^>]*aria-hidden="true"/);
  });

  it("counts its heading from the questions it really asks", () => {
    const four = render(<FinderSection locale="en" catalogue={catalogue} />);
    expect(four).toContain("Narrow the list in four questions");
    const three = render(
      <FinderSection
        locale="en"
        catalogue={{ ...catalogue, currencies: [] }}
      />,
    );
    expect(three).toContain("Narrow the list in three questions");
    const ar = render(<FinderSection locale="ar" catalogue={catalogue} />);
    expect(ar).toContain("ضيّق القائمة بأربعة أسئلة");
    expect(FINDER_COPY.en.title(1)).toBe("Narrow the list in one question");
  });

  it("does not promise matching, ranking or a time", () => {
    for (const locale of LOCALES) {
      const text = JSON.stringify([
        FINDER_COPY[locale].title(4),
        FINDER_COPY[locale].lead,
      ]);
      expect(text).not.toMatch(/best-fit|30 seconds|30 ثانية|تناسبك/);
    }
  });

  it("offers each country's own currencies to the budget question", () => {
    const html = render(
      <GuidedFinder
        locale="en"
        courseTypes={[]}
        countries={[
          { value: "gb", label: "United Kingdom", currencies: ["GBP", "SAR"] },
        ]}
        currencies={["EUR", "GBP", "SAR"]}
      />,
    );
    // Destination is the first question here; the currency is not shown yet,
    // and the chosen country's currencies reach the client as data.
    expect(html).toMatch(/name="country"[^>]*value="gb"/);
  });
});

describe("homepage copy", () => {
  /** Every string in a copy tree, calling the functions with sample values. */
  function strings(value: unknown): string[] {
    if (typeof value === "string") return [value];
    if (typeof value === "function") {
      return strings((value as (...a: unknown[]) => unknown)("X", 3, 4));
    }
    if (Array.isArray(value)) return value.flatMap(strings);
    if (value && typeof value === "object") {
      return Object.values(value).flatMap(strings);
    }
    return [];
  }

  it("has no em dash anywhere in the Arabic", () => {
    for (const text of [...strings(HOME_COPY.ar), ...strings(FINDER_COPY.ar)]) {
      expect(text).not.toMatch(/[—–]/);
    }
  });

  it("makes no verification, visa-grant or social-proof claim", () => {
    for (const text of [...strings(HOME_COPY.en), ...strings(FINDER_COPY.en)]) {
      expect(text).not.toMatch(
        /verified by|guarantee|approved|official|trusted by|rated|testimonial/i,
      );
    }
  });

  it("does not promise that prices are never estimated (a seasonal price is marked as an estimate)", () => {
    const trust = (locale: Locale) =>
      HOME_COPY[locale].why.find((item) =>
        item.body.match(locale === "en" ? /currency/ : /بالعملة/),
      )?.body ?? "";

    const en = trust("en");
    expect(en).toMatch(/currency the school actually bills in/);
    expect(en).toMatch(/Never converted/);
    expect(en).not.toMatch(/never estimated/i);
    expect(en).toMatch(
      /a course price changes with the season, it is marked as an estimate/,
    );

    const ar = trust("ar");
    expect(ar).toContain("بالعملة");
    expect(ar).toContain("بدون تحويل");
    expect(ar).not.toContain("ولا تقدير");
    expect(ar).toContain("سعر الدورة");
    expect(ar).toContain("تقديري");
  });

  it("uses the agreed Arabic terms", () => {
    const ar = strings(HOME_COPY.ar).join(" ");
    expect(ar).toContain("بريدج نولدج");
    expect(ar).toContain("معهد");
    expect(ar).not.toContain("مدرسة");
    expect(ar).not.toContain("مؤسسة");
  });
});
