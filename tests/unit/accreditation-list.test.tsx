import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { accreditationList } from "@/components/discovery/accreditation-list";

const render = (names: string[], locale: "en" | "ar") =>
  renderToStaticMarkup(<p>{accreditationList(names, locale)}</p>);

describe("accreditationList", () => {
  it("keeps the Arabic conjunction apart from a Latin name", () => {
    const html = render(["English UK", "British Council"], "ar");
    // «و» is a word of its own before a Latin name, never glued to it.
    expect(html).toContain("<span> و </span>");
    expect(html).not.toMatch(/و<\/span><span><bdi/);
    const three = render(["A", "B", "C"], "ar").replace(/<[^>]+>/g, "");
    expect(three).toBe("A، و B، و C");
  });

  it("marks each school-written name English inside an Arabic page", () => {
    const html = render(["English UK", "British Council"], "ar");
    expect(html.match(/<bdi class="inline-block" lang="en">/g)).toHaveLength(2);
  });

  it("is unchanged in English", () => {
    const html = render(["English UK", "British Council"], "en");
    expect(html.replace(/<[^>]+>/g, "")).toBe("English UK, British Council");
    expect(html).not.toContain('lang="en"');
  });
});
