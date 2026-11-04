import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AdminNav } from "@/components/admin/agents/admin-nav";

describe("admin navigation", () => {
  const html = (locale: "en" | "ar") =>
    renderToStaticMarkup(<AdminNav current="marketing" locale={locale} />);

  it("is one scrolling row on a phone and wraps from sm up", () => {
    const out = html("en");
    expect(out).toContain("overflow-x-auto");
    expect(out).toContain("sm:flex-wrap");
    expect(out).toContain("sm:overflow-visible");
  });

  it("keeps all eleven sections, one current, each with a department dot", () => {
    const out = html("en");
    expect(out.match(/<a /g)).toHaveLength(11);
    expect(out.match(/aria-current="page"/g)).toHaveLength(1);
    expect(out.match(/bg-dept-/g)).toHaveLength(11);
    // The dot is decoration; the name is always written.
    expect(out.match(/aria-hidden="true"/g)?.length).toBeGreaterThanOrEqual(11);
  });

  it("renders in Arabic too", () => {
    expect(html("ar").match(/<a /g)).toHaveLength(11);
  });
});
