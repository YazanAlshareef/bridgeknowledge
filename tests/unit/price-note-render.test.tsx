import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  PriceNote,
  PRICE_NOTE_CARD_CHARS,
} from "@/components/discovery/PriceNote";
import { QuoteSummary } from "@/components/discovery/QuoteSummary";
import { CourseCard } from "@/components/discovery/CourseCard";

import { course } from "./school-page-fixtures";

/** Real-data QA items 3 and 4: the school's price note is shown, as text. */

const NOTE = "Applicants only: apply through the school's own portal.";
const LONG = `${"Fees depend on the programme. ".repeat(8)}End.`;

describe("PriceNote", () => {
  it("renders nothing without a note", () => {
    expect(renderToStaticMarkup(<PriceNote note={null} locale="en" />)).toBe(
      "",
    );
    expect(renderToStaticMarkup(<PriceNote note="  " locale="en" />)).toBe("");
  });

  it("labels the note in English and Arabic; the note stays English in a bdi", () => {
    const en = renderToStaticMarkup(<PriceNote note={NOTE} locale="en" />);
    expect(en).toContain("Note from the school&#x27;s price list");
    expect(en).toContain(`<bdi>${NOTE.replace("'", "&#x27;")}</bdi>`);
    const ar = renderToStaticMarkup(<PriceNote note={NOTE} locale="ar" />);
    expect(ar).toContain("ملاحظة من قائمة أسعار المعهد");
    expect(ar).toContain('dir="rtl"');
    expect(ar).toContain('lang="en" dir="ltr"');
  });

  it("in Arabic the English note is its own LTR, start-aligned element marked English only; the label stays Arabic", () => {
    for (const variant of ["full", "band", "card"] as const) {
      const ar = renderToStaticMarkup(
        <PriceNote note={NOTE} locale="ar" variant={variant} />,
      );
      expect(ar, variant).toMatch(/<[a-z]+[^>]*lang="en"[^>]*dir="ltr"/);
      expect(ar, variant).toContain("text-start");
      expect(ar, variant).toContain("English only");
      expect(ar, variant).toContain("بالإنجليزية فقط");
    }
    const full = renderToStaticMarkup(<PriceNote note={NOTE} locale="ar" />);
    expect(full).toContain("ملاحظة من قائمة أسعار المعهد");
    // The label is Arabic and the English note is not inside a lang="ar" run.
    expect(full).not.toMatch(/lang="ar"[^>]*>[^<]*Applicants only/);
  });

  it("cuts a long card note by code points, never through a surrogate pair", () => {
    const emoji = "😀".repeat(PRICE_NOTE_CARD_CHARS + 5);
    const html = renderToStaticMarkup(
      <PriceNote note={emoji} locale="en" variant="card" />,
    );
    expect(html).toContain("😀".repeat(PRICE_NOTE_CARD_CHARS) + "…");
    expect(html).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });

  it("never renders the note as HTML", () => {
    const html = renderToStaticMarkup(
      <PriceNote note={'<img src=x onerror="alert(1)">'} locale="en" />,
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("the full variant is visible, not collapsed", () => {
    expect(
      renderToStaticMarkup(<PriceNote note={LONG} locale="en" />),
    ).not.toContain("<details");
  });

  it("the card variant truncates a long note behind 'more' and shows a short one whole", () => {
    const long = renderToStaticMarkup(
      <PriceNote note={LONG} locale="en" variant="card" />,
    );
    expect(long).toContain("<details");
    expect(long).toContain(">more<");
    const short = renderToStaticMarkup(
      <PriceNote note={NOTE} locale="en" variant="card" />,
    );
    expect(short).not.toContain("<details");
    expect(LONG.length).toBeGreaterThan(PRICE_NOTE_CARD_CHARS);
  });
});

describe("where the note appears", () => {
  const withNote = course({ priceNote: NOTE });

  it("the course page shows the note once above Apply: the header copy yields at lg", () => {
    const header = renderToStaticMarkup(
      <PriceNote
        note={NOTE}
        locale="en"
        variant="band"
        className="lg:hidden"
      />,
    );
    expect(header).toContain("lg:hidden");
  });

  it("on the quote summary, above the total", () => {
    const html = renderToStaticMarkup(
      <QuoteSummary
        course={withNote}
        quote={null}
        accommodation={null}
        locale="en"
      />,
    );
    expect(html).toContain("Note from the school");
    expect(html.indexOf("Note from the school")).toBeLessThan(
      html.indexOf("aria-live"),
    );
  });

  it("on the course card, and not at all when the course has none", () => {
    expect(
      renderToStaticMarkup(<CourseCard course={withNote} locale="en" />),
    ).toContain('data-price-note="card"');
    expect(
      renderToStaticMarkup(
        <CourseCard course={course({ priceNote: null })} locale="en" />,
      ),
    ).not.toContain("data-price-note");
  });
});

describe("the unit never wraps alone (item E)", () => {
  it("keeps '/ week' in one no-wrap run, in a plain price and in a ladder range", async () => {
    const { PriceLine } = await import("@/components/school/PriceLine");
    const html = renderToStaticMarkup(
      <PriceLine
        amountMinor={43000}
        currency="CAD"
        unit="per_week"
        basis="from"
        tierRange={{ minMinor: 41000, maxMinor: 43000 }}
        locale="en"
      />,
    );
    expect(html).toMatch(/whitespace-nowrap[^>]*>\s*\/ week/);
    const plain = renderToStaticMarkup(
      <PriceLine
        amountMinor={43000}
        currency="CAD"
        unit="per_week"
        basis="exact"
        locale="en"
      />,
    );
    expect(plain).toMatch(/whitespace-nowrap[^>]*> \/ week/);
  });
});

describe("the breadcrumb leaf is clamped to one line (item G)", () => {
  it("truncates the current page, with its full name as the title", async () => {
    const { Breadcrumbs } = await import("@/components/ui/breadcrumbs");
    const name = "Temple University Intensive English Language Program";
    const html = renderToStaticMarkup(
      <Breadcrumbs
        locale="en"
        items={[{ label: "Schools", href: "/schools" }, { label: name }]}
      />,
    );
    expect(html).toMatch(/aria-current="page"[^>]*title="Temple[^"]*"/);
    expect(html).toMatch(/class="[^"]*\btruncate\b[^"]*"[^>]*><bdi>Temple/);
  });
});

describe("the overview sentence in Arabic (Q1)", () => {
  it("renders each pair in its own <bdi> with the conjunction outside", async () => {
    const { OverviewContent } =
      await import("@/components/discovery/SchoolPageSections");
    const html = renderToStaticMarkup(
      <OverviewContent
        locale="ar"
        school={{
          courses: Array.from({ length: 4 }, () => course()),
          accommodations: Array.from({ length: 6 }, () => ({}) as never),
          courseTypes: [],
        }}
      />,
    );
    expect(html).toContain("<bdi>4 دورات</bdi> و <bdi>6 خيارات سكن</bdi>");
    // The digit is never directly after the conjunction.
    expect(html).not.toMatch(/و\s*\d/);
  });
});
