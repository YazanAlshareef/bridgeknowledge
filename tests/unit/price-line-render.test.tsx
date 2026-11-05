import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PriceLine } from "@/components/school/PriceLine";
import { formatMoney } from "@/lib/format-money";

const norm = (value: string) =>
  value
    .replace(/[\u200e\u200f\u2066-\u2069]/g, "")
    .replace(/&nbsp;|[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const text = (html: string) => norm(html.replace(/<[^>]+>/g, " "));

const base = {
  amountMinor: 29500,
  currency: "EUR",
  unit: "per_week",
} as const;

describe("PriceLine", () => {
  it("shows an exact or legacy price as plain money with its unit", () => {
    for (const basis of ["exact", null, undefined] as const) {
      const out = text(
        renderToStaticMarkup(<PriceLine {...base} basis={basis} locale="en" />),
      );
      expect(out).toBe(norm(`${formatMoney(29500, "EUR", "en")} / week`));
    }
  });

  it("says 'From' for a from price with no ladder, and 'estimate' for an estimate", () => {
    expect(
      text(
        renderToStaticMarkup(<PriceLine {...base} basis="from" locale="en" />),
      ),
    ).toMatch(/^From .*\/ week$/);
    expect(
      text(
        renderToStaticMarkup(
          <PriceLine {...base} basis="estimate" locale="en" />,
        ),
      ),
    ).toMatch(/estimate/i);
    expect(
      text(
        renderToStaticMarkup(
          <PriceLine {...base} basis="estimate" locale="ar" />,
        ),
      ),
    ).toContain("تقديري");
  });

  it("shows a ladder as 'From 195 to 295 / week' in the school's own currency", () => {
    const en = text(
      renderToStaticMarkup(
        <PriceLine
          {...base}
          basis="from"
          tierRange={{ minMinor: 19500, maxMinor: 29500 }}
          locale="en"
        />,
      ),
    );
    expect(en).toBe(
      norm(
        `From ${formatMoney(19500, "EUR", "en")} to ${formatMoney(29500, "EUR", "en")} / week`,
      ),
    );
    const ar = text(
      renderToStaticMarkup(
        <PriceLine
          {...base}
          basis="from"
          tierRange={{ minMinor: 19500, maxMinor: 29500 }}
          locale="ar"
        />,
      ),
    );
    expect(ar).toBe(
      norm(
        `من ${formatMoney(19500, "EUR", "ar")} إلى ${formatMoney(29500, "EUR", "ar")} / أسبوع`,
      ),
    );
    expect(ar).toMatch(/195/); // Western digits
    expect(ar).not.toMatch(/[٠-٩]/);
  });

  it("isolates money for bidi in Arabic", () => {
    const html = renderToStaticMarkup(
      <PriceLine
        {...base}
        basis="from"
        tierRange={{ minMinor: 19500, maxMinor: 29500 }}
        locale="ar"
      />,
    );
    expect(html).toContain("<bdi>");
  });

  it("leaves out 'From' when the caller already says it (the search card)", () => {
    const out = text(
      renderToStaticMarkup(
        <PriceLine
          {...base}
          basis="from"
          showFrom={false}
          tierRange={{ minMinor: 19500, maxMinor: 29500 }}
          locale="en"
        />,
      ),
    );
    expect(out.startsWith("From")).toBe(false);
    expect(out).toContain(" to ");
  });

  it("a ladder whose ends are equal is just the price", () => {
    const out = text(
      renderToStaticMarkup(
        <PriceLine
          {...base}
          tierRange={{ minMinor: 29500, maxMinor: 29500 }}
          locale="en"
        />,
      ),
    );
    expect(out).not.toContain(" to ");
  });

  it("shows a running promotion with its end date (Western digits in Arabic)", () => {
    const en = text(
      renderToStaticMarkup(
        <PriceLine
          {...base}
          promo={{ priceMinor: 26550, endsOn: "2026-12-31" }}
          locale="en"
        />,
      ),
    );
    expect(en).toContain(formatMoney(26550, "EUR", "en"));
    expect(en).toContain("31 Dec 2026");
    const ar = text(
      renderToStaticMarkup(
        <PriceLine
          {...base}
          promo={{ priceMinor: 26550, endsOn: "2026-12-31" }}
          locale="ar"
        />,
      ),
    );
    expect(ar).toContain("2026");
    expect(ar).not.toMatch(/[٠-٩]/);
  });

  it("shows when the price was checked, only when given", () => {
    const en = text(
      renderToStaticMarkup(
        <PriceLine {...base} checkedOn="2026-11-03" locale="en" />,
      ),
    );
    expect(en).toContain("Price checked on 3 Nov 2026");
    const ar = text(
      renderToStaticMarkup(
        <PriceLine {...base} checkedOn="2026-11-03" locale="ar" />,
      ),
    );
    expect(ar).toContain("تم التحقق من السعر");
    expect(
      text(renderToStaticMarkup(<PriceLine {...base} locale="en" />)),
    ).not.toContain("checked");
  });

  it("a missing amount reads as price unavailable, never free", () => {
    const out = text(
      renderToStaticMarkup(
        <PriceLine
          amountMinor={null}
          currency={null}
          unit="per_week"
          locale="en"
        />,
      ),
    );
    expect(out).toBe(norm(formatMoney(null, null, "en")));
  });
});

describe("PriceLine: an estimate with a ladder keeps its label", () => {
  const props = {
    ...base,
    basis: "estimate" as const,
    tierRange: { minMinor: 19500, maxMinor: 29500 },
  };
  it.each([
    ["en", "(estimate)"],
    ["ar", "(تقديري)"],
  ] as const)("says it in %s", (locale, label) => {
    const out = text(
      renderToStaticMarkup(<PriceLine {...props} locale={locale} />),
    );
    expect(out).toContain(label);
    expect(out).toContain(locale === "en" ? " to " : "إلى");
  });
  it("a plain from-ladder has no estimate label", () => {
    const out = text(
      renderToStaticMarkup(<PriceLine {...props} basis="from" locale="en" />),
    );
    expect(out).not.toContain("estimate");
  });
});

describe("PriceLine: a promotion is information, to be confirmed", () => {
  it.each([
    ["en", "confirm with the school"],
    ["ar", "أكّد مع المدرسة"],
  ] as const)("says so in %s", (locale, phrase) => {
    const out = text(
      renderToStaticMarkup(
        <PriceLine
          {...base}
          promo={{ priceMinor: 26550, endsOn: "2026-12-31" }}
          locale={locale}
        />,
      ),
    );
    expect(out).toContain(phrase);
  });
});
