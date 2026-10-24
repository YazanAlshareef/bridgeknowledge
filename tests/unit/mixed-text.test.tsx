import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ApplicationCard } from "@/components/application/ApplicationCard";
import { AuthForm } from "@/components/auth/AuthForm";
import { SchoolCard } from "@/components/discovery/SchoolCard";
import { Textarea } from "@/components/ui/textarea";
import { ToastProvider } from "@/components/ui/toast";
import { PriceTag } from "@/components/ui/price-tag";
import { EMPTY_FILTERS } from "@/components/discovery/search-filters";
import { schoolTextLang } from "@/lib/locale";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

/**
 * English text inside an Arabic page (D-0057): a school writes its name, summary
 * and course names in English. Isolated with `<bdi>` so its punctuation stays
 * with it, and marked `lang="en"` so a screen reader switches voice. The same
 * on an English page adds nothing: the page's own `lang` already says it.
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);

const school: SchoolSearchResult = {
  id: "00000000-0000-0000-0000-000000000001",
  slug: "oak",
  name: "Oak (City) School",
  city: { id: "c", nameEn: "London", nameAr: "لندن", slug: "london" },
  country: {
    code: "gb",
    nameEn: "United Kingdom",
    nameAr: "المملكة المتحدة",
    slug: "uk",
  },
  summary: "A small school.",
  accreditations: [],
  yearFounded: null,
  prices: [{ currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 }],
  activeCourseCount: 1,
  coverImageUrl: null,
  coverImageAlt: null,
  courseTypes: ["general_english"],
  lessonsPerWeek: null,
  minEntryLevel: null,
  ageRange: null,
  weeks: { min: 1, max: null },
};

describe("schoolTextLang", () => {
  it("is English inside an Arabic page and absent on an English one", () => {
    expect(schoolTextLang("ar")).toBe("en");
    expect(schoolTextLang("en")).toBeUndefined();
    expect(schoolTextLang(undefined)).toBeUndefined();
  });
});

describe("a school's own text inside an Arabic page", () => {
  it("is isolated and marked English on the card", () => {
    const html = render(<SchoolCard school={school} locale="ar" />);
    expect(html).toContain('<bdi lang="en">Oak (City) School</bdi>');
    expect(html).toContain('<bdi lang="en">A small school.</bdi>');
  });

  it("is isolated but left unmarked on an English page", () => {
    const html = render(<SchoolCard school={school} locale="en" />);
    expect(html).toContain("<bdi>Oak (City) School</bdi>");
    expect(html).not.toContain('<bdi lang="en">');
  });

  it("carries the course on an application card, and the school as its title", () => {
    const card = (titleLang?: "en") =>
      render(
        <ToastProvider locale="ar">
          <ApplicationCard
            href="/applications/1"
            reference="BK-1"
            title="Oak School"
            titleLang={titleLang}
            subtitle="IELTS (6 weeks)"
            status="submitted"
            statusLabel="Submitted"
            unread={0}
            quoted={null}
            locale="ar"
          />
        </ToastProvider>,
      );
    const html = card("en");
    expect(html).toContain('<bdi lang="en">Oak School</bdi>');
    expect(html).toContain('<bdi lang="en">IELTS (6 weeks)</bdi>');
    // A person's name as the title (the school's view) is not forced to English.
    expect(card()).toContain("<bdi>Oak School</bdi>");
  });
});

describe("a price among Arabic words", () => {
  it("is one isolated run, so the words around it cannot pull its symbol", () => {
    const html = render(
      <PriceTag
        amountMinor={24000}
        currency="GBP"
        locale="ar"
        from
        unit="week"
      />,
    );
    expect(html).toMatch(/<bdi class="font-semibold">[^<]*240\.00[^<]*<\/bdi>/);
    expect(html).toContain("من");
    expect(html).toContain("/ أسبوع");
  });

  it("is isolated in English too", () => {
    expect(
      render(<PriceTag amountMinor={24000} currency="GBP" locale="en" />),
    ).toContain("<bdi");
  });
});

describe("free text takes its direction from what is typed", () => {
  it("sets dir=auto on the name fields of the sign-up form", () => {
    const html = render(<AuthForm mode="register" locale="ar" />);
    for (const name of ["firstName", "lastName"]) {
      expect(html).toMatch(
        new RegExp(
          `<input[^>]*name="${name}"[^>]*dir="auto"|<input[^>]*dir="auto"[^>]*name="${name}"`,
        ),
      );
    }
    // An email address and a password stay left to right.
    expect(html).not.toMatch(/<input[^>]*type="email"[^>]*dir="auto"/);
  });

  it("sets dir=auto on a text area, and on the search boxes", () => {
    expect(render(<Textarea label="Question" />)).toContain('dir="auto"');
    const read = (file: string) =>
      readFileSync(join(process.cwd(), file), "utf8");
    expect(read("src/components/home/HeroSearch.tsx")).toContain('dir="auto"');
    expect(read("src/components/auth/SchoolPicker.tsx")).toContain(
      'dir="auto"',
    );
  });
});

describe("every free-text field follows what is typed (review of D-0057)", () => {
  const field = (html: string, name: string) =>
    html.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`))?.[0] ?? "";

  it("the school name box on /schools", async () => {
    const { FilterForm } = await import("@/components/discovery/FilterForm");
    const html = render(
      <FilterForm
        formId="f"
        values={EMPTY_FILTERS}
        priceBoxes={{ min: "", max: "" }}
        serverErrors={{}}
        countries={[]}
        currencies={["GBP"]}
        courseTypes={[]}
        locale="ar"
        onApply={() => {}}
      />,
    );
    expect(field(html, "name")).toContain('dir="auto"');
  });

  it("the advisor's text-entry fields", async () => {
    const { AdvisorForm } = await import("@/components/advisor/AdvisorForm");
    const html = render(
      <AdvisorForm
        countries={[]}
        currencies={["GBP"]}
        courseTypes={[]}
        locale="ar"
        signedIn={false}
      />,
    );
    for (const name of ["budget", "weeks", "age", "start"]) {
      expect(field(html, name), name).toContain('dir="auto"');
    }
  });
});
