import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SchoolProse } from "@/components/discovery/SchoolProse";

const EN = "A language school by the sea.";
const AR = "معهد لغات على البحر.";

const html = (props: {
  en: string | null;
  ar: string | null;
  locale: "en" | "ar";
}) =>
  renderToStaticMarkup(
    <SchoolProse {...props} className="line-clamp-2">
      {(text) => text}
    </SchoolProse>,
  );

describe("SchoolProse: Arabic text with an honest English fallback (AR1)", () => {
  it("renders nothing without any text", () => {
    expect(html({ en: null, ar: null, locale: "ar" })).toBe("");
  });

  it("English locale shows the English text only", () => {
    const out = html({ en: EN, ar: AR, locale: "en" });
    expect(out).toContain(EN);
    expect(out).not.toContain(AR);
    expect(out).not.toContain("English only");
  });

  it("Arabic locale prefers the Arabic text, with no fallback cue", () => {
    const out = html({ en: EN, ar: AR, locale: "ar" });
    expect(out).toContain(AR);
    expect(out).not.toContain(EN);
    expect(out).not.toContain("English only");
  });

  it("Arabic locale without Arabic text shows the English in an LTR, start-aligned element with a cue", () => {
    const out = html({ en: EN, ar: null, locale: "ar" });
    expect(out).toMatch(/<p[^>]*lang="en"[^>]*dir="ltr"[^>]*>/);
    expect(out).toContain("text-start");
    expect(out).toContain(EN);
    // The clamp class is on the English element itself, so the ellipsis lands
    // at the end of the left-to-right line.
    expect(out).toMatch(/lang="en"[^>]*class="[^"]*line-clamp-2/);
    expect(out).toContain("English only");
    expect(out).toContain("بالإنجليزية فقط");
  });
});
