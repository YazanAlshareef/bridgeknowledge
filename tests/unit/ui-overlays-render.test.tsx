import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Accordion } from "@/components/ui/accordion";
import { CityCard, contourPaths } from "@/components/ui/city-card";
import { Dialog } from "@/components/ui/dialog";
import { FactList } from "@/components/ui/fact-list";
import { Menu } from "@/components/ui/menu";
import { Pagination } from "@/components/ui/pagination";
import { PriceTag } from "@/components/ui/price-tag";
import { Sheet } from "@/components/ui/sheet";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { AnchorTabs, Tabs } from "@/components/ui/tabs";
import { ToastProvider } from "@/components/ui/toast";

const render = (element: ReactElement) => renderToStaticMarkup(element);

describe("CityCard", () => {
  const card = (seed: string, locale: "en" | "ar" = "en") =>
    render(
      <CityCard
        cityName="London"
        countryName="United Kingdom"
        locale={locale}
        seed={seed}
      />,
    );

  it("renders identical markup for the same seed, so server and client agree", () => {
    expect(card("sheffield")).toBe(card("sheffield"));
  });

  it("draws a different pattern for a different seed", () => {
    expect(card("sheffield")).not.toBe(card("leeds"));
  });

  it("draws 8 to 14 contour paths", () => {
    for (const seed of ["sheffield", "leeds", "perth", ""]) {
      for (const variant of ["tile", "banner"] as const) {
        const count = contourPaths(seed, variant).length;
        expect(count).toBeGreaterThanOrEqual(8);
        expect(count).toBeLessThanOrEqual(14);
      }
    }
  });

  it("is an image with a label saying it is an illustration, in English", () => {
    const html = card("sheffield");
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Illustration: London, United Kingdom"');
    expect(html).toContain(">Illustration<");
    expect(html).not.toContain("<img");
  });

  it("says the same in Arabic", () => {
    const html = card("sheffield", "ar");
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="رسم توضيحي:');
    expect(html).toContain(">رسم توضيحي<");
  });

  it("uses the 21:9 box for the banner and 4:3 for the tile", () => {
    expect(card("x")).toContain("aspect-[4/3]");
    expect(
      render(
        <CityCard
          cityName="London"
          countryName="UK"
          locale="en"
          seed="x"
          variant="banner"
        />,
      ),
    ).toContain("aspect-[21/9]");
  });
});

describe("PriceTag", () => {
  it("formats 24000 GBP minor as pounds, never the raw integer", () => {
    const html = render(
      <PriceTag amountMinor={24000} currency="GBP" locale="en" />,
    );
    expect(html).toContain("£240");
    expect(html).not.toContain("24000");
    expect(html).toContain("tabular-nums");
  });

  it("reads the exponent from the currency: JPY has no minor unit", () => {
    expect(
      render(<PriceTag amountMinor={1500} currency="JPY" locale="en" />),
    ).toContain("¥1,500");
  });

  it("adds the from prefix and the unit", () => {
    const html = render(
      <PriceTag
        amountMinor={17300}
        currency="EUR"
        locale="en"
        from
        unit="week"
      />,
    );
    expect(html).toContain("From");
    expect(html).toContain("€173");
    expect(html).toContain("/ week");
  });

  it("uses Arabic wording and Western digits in Arabic", () => {
    const html = render(
      <PriceTag
        amountMinor={17300}
        currency="EUR"
        locale="ar"
        from
        unit="week"
      />,
    );
    expect(html).toContain("من");
    expect(html).toContain("/ أسبوع");
    expect(html).toContain("173");
    expect(html).not.toMatch(/[٠-٩]/);
  });

  it("a missing price says so and drops the prefix and unit", () => {
    for (const [amount, currency] of [
      [null, "GBP"],
      [undefined, "GBP"],
      [24000, null],
      [24000, undefined],
      [24000, "XX"],
    ] as const) {
      const html = render(
        <PriceTag
          amountMinor={amount}
          currency={currency}
          locale="en"
          from
          unit="week"
        />,
      );
      expect(html).toContain("Price on request");
      // "From Price on request / week" read as a price. It is not one.
      expect(html).not.toContain("From");
      expect(html).not.toContain("/ week");
    }
    const ar = render(
      <PriceTag
        amountMinor={null}
        currency="GBP"
        locale="ar"
        from
        unit="total"
      />,
    );
    expect(ar).toContain("السعر عند الطلب");
    expect(ar).not.toContain("إجمالي");
  });

  it("does not present a missing price as free", () => {
    const html = render(
      <PriceTag amountMinor={Number.NaN} currency="GBP" locale="en" />,
    );
    expect(html).toContain("Price on request");
  });
});

describe("FactList", () => {
  it("is a description list: dl, dt, dd", () => {
    const html = render(
      <FactList
        items={[
          { label: "Lessons per week", value: "20" },
          { label: "Minimum age", value: "16" },
        ]}
      />,
    );
    expect(html).toContain("<dl");
    expect(html.match(/<dt/g)).toHaveLength(2);
    expect(html.match(/<dd/g)).toHaveLength(2);
    expect(html).toContain("tabular-nums");
  });
});

describe("Accordion", () => {
  const items = [
    { title: "One", content: "First", defaultOpen: true },
    { title: "Two", content: "Second" },
  ];

  it("is native details and summary", () => {
    const html = render(<Accordion items={items} />);
    expect(html.match(/<details/g)).toHaveLength(2);
    expect(html.match(/<summary/g)).toHaveLength(2);
  });

  it("opens only the rows marked open", () => {
    const html = render(<Accordion items={items} />);
    expect(html.match(/<details[^>]* open=""/g)).toHaveLength(1);
  });

  it("passes the group name for an exclusive group", () => {
    expect(render(<Accordion items={items} name="faq" />)).toContain(
      'name="faq"',
    );
  });
});

describe("AnchorTabs", () => {
  it("links to the given section ids in a labelled nav", () => {
    const html = render(
      <AnchorTabs
        label="Sections"
        items={[
          { id: "colour", label: "Colour" },
          { id: "type", label: "Type" },
        ]}
      />,
    );
    expect(html).toContain('aria-label="Sections"');
    expect(html).toContain('href="#colour"');
    expect(html).toContain('href="#type"');
    expect(html).toContain("sticky");
  });
});

describe("Tabs", () => {
  const tabs = [
    { id: "a", label: "A", panel: "Panel A" },
    { id: "b", label: "B", panel: "Panel B" },
  ];

  it("follows the ARIA tabs pattern with a roving tabindex", () => {
    const html = render(<Tabs tabs={tabs} label="Sample" />);
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html.match(/role="tabpanel"/g)).toHaveLength(2);
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('aria-selected="false"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain("aria-controls=");
  });

  it("hides the panels that are not selected but keeps them in the page", () => {
    const html = render(<Tabs tabs={tabs} label="Sample" value="b" />);
    expect(html).toContain("Panel A");
    expect(html.match(/hidden=""/g)).toHaveLength(1);
  });
});

describe("Tabs with a value that matches no tab", () => {
  const tabs = [
    { id: "a", label: "A", panel: "Panel A" },
    { id: "b", label: "B", panel: "Panel B" },
  ];

  it("falls back to the first tab, so the tablist stays reachable", () => {
    for (const html of [
      render(<Tabs tabs={tabs} label="S" value="typo" />),
      render(<Tabs tabs={tabs} label="S" defaultValue="typo" />),
    ]) {
      // Exactly one tab is in the tab order and it is the first.
      expect(
        html.match(/tabindex="0"[^>]*role="tab"|role="tab"[^>]*tabindex="0"/g),
      ).toHaveLength(1);
      expect(html).toMatch(/aria-selected="true"[^>]*>A</);
      expect(html.match(/hidden=""/g)).toHaveLength(1);
    }
  });
});

describe("Dialog and Sheet", () => {
  it("render closed: no open attribute, named by the title", () => {
    const dialog = render(
      <Dialog open={false} onClose={() => {}} title="Remove?" locale="en" />,
    );
    expect(dialog).toContain("<dialog");
    expect(dialog).not.toMatch(/<dialog[^>]*\sopen(=|>|\s)/);
    expect(dialog).toContain("aria-labelledby=");
    expect(dialog).toContain("<h2");
    expect(dialog).toContain('aria-label="Close"');

    const sheet = render(
      <Sheet open={false} onClose={() => {}} title="Filters" locale="ar" />,
    );
    expect(sheet).not.toMatch(/<dialog[^>]*\sopen(=|>|\s)/);
    expect(sheet).toContain('aria-label="إغلاق"');
  });

  it("links the description when there is one", () => {
    const html = render(
      <Dialog
        open={false}
        onClose={() => {}}
        title="T"
        description="D"
        locale="en"
      />,
    );
    expect(html).toContain("aria-describedby=");
  });

  it("rules off its title with a hairline, so scrolled content does not read as part of it", () => {
    const html = render(
      <Sheet open={false} onClose={() => {}} title="Filters" locale="en" />,
    );
    const header = html.slice(
      html.indexOf("Filters") - 400,
      html.indexOf("Filters"),
    );
    expect(header).toMatch(/border-line[^"]*border-b|border-b[^"]*border-line/);
  });

  it("puts the sheet footer in a slot only when given", () => {
    const without = render(
      <Sheet open={false} onClose={() => {}} title="T" locale="en" />,
    );
    const withFooter = render(
      <Sheet
        open={false}
        onClose={() => {}}
        title="T"
        locale="en"
        footer={<button>Show results</button>}
      />,
    );
    expect(without).not.toContain("Show results");
    expect(withFooter).toContain("Show results");
  });
});

describe("Menu", () => {
  it("is a details element, so it works without JavaScript", () => {
    const html = render(
      <Menu trigger="Account">
        <a href="/x">Profile</a>
      </Menu>,
    );
    expect(html).toContain("<details");
    expect(html).toContain("<summary");
    expect(html).toContain("min-h-11");
    expect(html).toContain("end-0");
  });

  it("caps the panel at the viewport width so it cannot overflow a phone", () => {
    const html = render(
      <Menu trigger="Account">
        <a href="/x">Profile</a>
      </Menu>,
    );
    expect(html).toContain("max-w-[calc(100vw-2rem)]");
  });

  it("can align to the start edge", () => {
    expect(
      render(
        <Menu trigger="Account" align="start">
          <a href="/x">Profile</a>
        </Menu>,
      ),
    ).toContain("start-0");
  });
});

describe("ToastProvider", () => {
  it("mounts an empty polite live region on first render", () => {
    const html = render(
      <ToastProvider locale="en">
        <p>page</p>
      </ToastProvider>,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
  });
});

describe("StickyActionBar", () => {
  it("marks itself so globals.css can reserve room below the footer", () => {
    // The bar sits in <main>, and the footer comes after it, so padding in
    // <main> cannot help: the bar covers the last ~5rem of the DOCUMENT, which
    // is the footer. The room is reserved on <body> by a :has() rule keyed on
    // this attribute.
    expect(render(<StickyActionBar>Go</StickyActionBar>)).toContain(
      'data-action-bar="phone"',
    );
    expect(
      render(<StickyActionBar mobileOnly={false}>Go</StickyActionBar>),
    ).toContain('data-action-bar="always"');
  });

  it("does not claim room when it is in flow", () => {
    expect(
      render(<StickyActionBar fixed={false}>Go</StickyActionBar>),
    ).not.toContain("data-action-bar");
  });

  it("has a rule in globals.css that pads the body for it, on phones only for the phone bar", () => {
    const css = readFileSync(
      join(process.cwd(), "src/app/globals.css"),
      "utf-8",
    );
    expect(css).toMatch(
      /body:has\(\[data-action-bar\]\)\s*\{[^}]*padding-bottom:[^;}]*safe-area-inset-bottom/,
    );
    // The phone-only bar gives the room back from `sm` (40rem) up.
    expect(css).toMatch(
      /@media \(min-width: 40rem\)\s*\{\s*body:has\(\[data-action-bar="phone"\]\)[^}]*padding-bottom:\s*0/,
    );
  });

  it("is fixed, safe-area aware and phone-only by default", () => {
    const html = render(<StickyActionBar>Go</StickyActionBar>);
    expect(html).toContain("fixed");
    expect(html).toContain("safe-area-inset-bottom");
    expect(html).toContain("sm:hidden");
  });

  it("can be shown at every width", () => {
    expect(
      render(<StickyActionBar mobileOnly={false}>Go</StickyActionBar>),
    ).not.toContain("sm:hidden");
  });
});

describe("Pagination on a phone", () => {
  it("keeps the current page and states the total, hiding the rest below sm", () => {
    const html = render(
      <Pagination
        page={5}
        totalPages={12}
        href={(p) => `?p=${p}`}
        locale="en"
      />,
    );
    expect(html).toContain("of 12");
    expect(html).toContain("hidden sm:list-item");
  });
});
