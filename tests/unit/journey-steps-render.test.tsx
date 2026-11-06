import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { JourneySteps } from "@/components/how-it-works/JourneySteps";

describe("how it works: the six steps", () => {
  it("lists Find, Compare, Quote, Apply, Visa, Arrive in order, numbered 1 to 6", () => {
    const html = renderToStaticMarkup(<JourneySteps locale="en" />);
    const order = ["Find", "Compare", "Quote", "Apply", "Visa", "Arrive"].map(
      (label) => html.indexOf(label),
    );
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html.match(/<li /g)).toHaveLength(6);
  });

  it("links the steps that have a public page, and only those", () => {
    const html = renderToStaticMarkup(<JourneySteps locale="en" />);
    expect(html).toContain('href="/schools"');
    expect(html).toContain('href="/compare"');
    expect(html).toContain('href="/visa"');
    expect(html.match(/<a /g)).toHaveLength(3);
  });

  it("never says the platform grants visas, in either language", () => {
    for (const locale of ["en", "ar"] as const) {
      const html = renderToStaticMarkup(<JourneySteps locale={locale} />);
      expect(html.toLowerCase()).not.toMatch(
        /guarantee|we (grant|issue) visas/,
      );
    }
    expect(renderToStaticMarkup(<JourneySteps locale="en" />)).toContain(
      "does not grant or approve visas",
    );
  });

  it("reads in Arabic", () => {
    expect(renderToStaticMarkup(<JourneySteps locale="ar" />)).toContain(
      "التأشيرة",
    );
  });
});
