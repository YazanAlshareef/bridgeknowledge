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
});
