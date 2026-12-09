import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Reassurance, reassurancePoints } from "@/components/home/Reassurance";
import { HOME_COPY } from "@/components/home/home-copy";
import { HOW_IT_WORKS_COPY } from "@/components/how-it-works/how-it-works-copy";

describe("Reassurance", () => {
  it("reuses three statements the site already makes, in both languages", () => {
    for (const locale of ["en", "ar"] as const) {
      const points = reassurancePoints(locale);
      expect(points).toHaveLength(3);
      const copy = HOW_IT_WORKS_COPY[locale];
      expect(points[0]).toBe(copy.weDoNotItems[0]);
      expect(points[1]).toBe(copy.weDoNotItems[1]);
      expect(points[2]).toBe(HOME_COPY[locale].why[2]?.body);
      const html = renderToStaticMarkup(<Reassurance locale={locale} id="r" />);
      for (const point of points) {
        expect(html).toContain(point.replace(/'/g, "&#x27;"));
      }
      expect(html).toContain('href="/how-it-works"');
    }
  });

  it("makes no claim of verification, a free service, ratings or counts", () => {
    const html = renderToStaticMarkup(<Reassurance locale="en" id="r" />);
    const words = html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'");
    expect(words).not.toMatch(/\bfree\b|verified|guarantee|\d/i);
    // No icons, cards or shadows (bridge-design section 6).
    expect(html).not.toContain("<svg");
    expect(html).not.toContain("shadow");
  });

  it("renders an ordinary list under a heading its section is named by", () => {
    const html = renderToStaticMarkup(<Reassurance locale="en" id="r" />);
    expect(html).toContain('aria-labelledby="r"');
    expect(html).toMatch(/<h2[^>]*id="r"/);
    expect(html.match(/<li/g)).toHaveLength(3);
  });

  it("uses its own heading, not the how-it-works one that promises a 'does' side", () => {
    for (const locale of ["en", "ar"] as const) {
      const html = renderToStaticMarkup(<Reassurance locale={locale} id="r" />);
      expect(html).toContain(HOME_COPY[locale].reassuranceTitle);
      expect(HOME_COPY[locale].reassuranceTitle).not.toBe(
        HOW_IT_WORKS_COPY[locale].doesTitle,
      );
    }
    expect(HOME_COPY.en.reassuranceTitle).toBe("What to know before you apply");
  });

  it("says the school review in the future tense on a draft application", () => {
    for (const locale of ["en", "ar"] as const) {
      const home = reassurancePoints(locale, "home");
      const draft = reassurancePoints(locale, "draft");
      expect(draft).toHaveLength(3);
      expect(draft[0]).toBe(home[0]);
      expect(draft[1]).toBe(home[1]);
      expect(draft[2]).toBe(HOME_COPY[locale].reassuranceDraftReview);
      expect(draft[2]).not.toBe(home[2]);
      const html = renderToStaticMarkup(
        <Reassurance locale={locale} id="r" variant="draft" />,
      );
      expect(html).toContain(draft[2]!.replace(/'/g, "&#x27;"));
      expect(html).not.toContain(home[2]!.replace(/'/g, "&#x27;"));
    }
    expect(reassurancePoints("en", "draft")[2]).toMatch(/^Once you submit,/);
    expect(reassurancePoints("en", "home")[2]).toMatch(
      /^Your application goes straight/,
    );
  });
});
