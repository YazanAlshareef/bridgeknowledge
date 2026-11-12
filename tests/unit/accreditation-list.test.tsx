import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { accreditationList } from "@/components/discovery/accreditation-list";

const html = (items: string[], locale: "en" | "ar") =>
  renderToStaticMarkup(<p>{accreditationList(items, locale)}</p>);

describe("accreditationList", () => {
  const items = ["English UK", "Languages Canada", "ACE (member list)"];

  it("Arabic uses '،' only, never a 'و' beside an English name (Q2, the exact cards)", () => {
    for (const list of [
      ["English UK", "Languages Canada", "ACE (member list)"],
      ["Education New Zealand", "Quality English (member list)"],
      ["Only One (member list)"],
    ]) {
      const ar = html(list, "ar");
      expect(ar).not.toContain("و");
      expect(ar).toContain(`<bdi>${list[list.length - 1]}</bdi></span>`);
    }
    expect(html(items, "ar")).toContain("<bdi>English UK</bdi>،");
  });

  it("isolates every English name and leaves the separator outside it", () => {
    for (const locale of ["en", "ar"] as const) {
      const out = html(items, locale);
      for (const name of items) {
        expect(out).toContain(`<bdi>${name}</bdi>`);
      }
    }
  });

  it("keeps each separator inside its name's group so it cannot wrap alone", () => {
    const en = html(items, "en");
    expect(en).toContain("<bdi>English UK</bdi>,</span>");
    const ar = html(items, "ar");
    expect(ar).toContain("<bdi>English UK</bdi>،");
  });

  it("English reads 'A, B, and C' with the comma against the name before it", () => {
    const en = html(items, "en");
    expect(en).toMatch(/English UK<\/bdi>,<\/span>/);
  });
});
