import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { accreditationList } from "@/components/discovery/accreditation-list";

const html = (items: string[], locale: "en" | "ar") =>
  renderToStaticMarkup(<p>{accreditationList(items, locale)}</p>);

describe("accreditationList", () => {
  const items = ["English UK", "Languages Canada", "ACE (member list)"];

  it("keeps the Arabic conjunction with the name it introduces, never at a line end", () => {
    const ar = html(items, "ar");
    // "و" sits inside the same inline-block as the name that follows it.
    expect(ar).toMatch(
      /<span class="inline-block max-w-full">و<bdi>ACE \(member list\)<\/bdi><\/span>/,
    );
    // ...and no bare "و" is left as its own text run.
    expect(ar).not.toMatch(/<span>[^<]*و<\/span>/);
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
    expect(ar).toContain("<bdi>English UK</bdi>،</span>");
  });

  it("English reads 'A, B, and C' with the comma against the name before it", () => {
    const en = html(items, "en");
    expect(en).toMatch(/English UK<\/bdi>,<\/span>/);
  });
});
