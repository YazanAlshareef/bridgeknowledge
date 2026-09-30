import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RemovableChip } from "@/components/ui/filter-chip";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { ICON_PATHS, type IconName } from "@/components/ui/icon-paths";
import { Input } from "@/components/ui/input";
import { Pagination, pageWindow } from "@/components/ui/pagination";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Stepper } from "@/components/ui/stepper";
import { TextLink } from "@/components/ui/text-link";

/**
 * Renders the primitives and reads the markup. These are behaviours a type
 * check cannot see: that a label is really wired to its field, that the
 * current page is marked, that an arrow mirrors and a clock does not.
 */

const render = (element: ReactElement) => renderToStaticMarkup(element);

describe("Icon", () => {
  it("is decorative by default: aria-hidden, not focusable, no role", () => {
    const html = render(<Icon name="search" />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('focusable="false"');
    expect(html).not.toContain("role=");
    expect(html).not.toContain("aria-label");
  });

  it("with a label becomes an image with that name and is not hidden", () => {
    const html = render(<Icon name="search" label="Search" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Search"');
    expect(html).not.toContain("aria-hidden");
  });

  it("draws on a 24 grid with the shared stroke settings", () => {
    const html = render(<Icon name="check" size={32} />);
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('width="32"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('stroke-width="1.5"');
  });

  it("mirrors directional icons in RTL and nothing else", () => {
    for (const name of [
      "chevron-left",
      "chevron-right",
      "arrow-left",
      "arrow-right",
    ] as const) {
      expect(render(<Icon name={name} />)).toContain("rtl:-scale-x-100");
    }
    for (const name of ["clock", "search", "check", "chevron-down"] as const) {
      expect(render(<Icon name={name} />)).not.toContain("rtl:-scale-x-100");
    }
  });

  it("has real path data for every icon in the set", () => {
    const names = Object.keys(ICON_PATHS) as IconName[];
    expect(names.length).toBeGreaterThanOrEqual(27);
    for (const name of names) {
      const html = render(<Icon name={name} />);
      const ds = [...html.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
      expect(ds.length, name).toBeGreaterThan(0);
      for (const d of ds) expect(d.trim().length, name).toBeGreaterThan(0);
    }
  });
});

describe("Button", () => {
  it("loading sets aria-busy, disables the button and shows a spinner", () => {
    const html = render(<Button loading>Save</Button>);
    expect(html).toContain('aria-busy="true"');
    expect(html).toMatch(/<button[^>]*\sdisabled=""/);
    expect(html).toContain("animate-spin");
    expect(html).toContain("Save");
  });

  it("is not busy or disabled by default", () => {
    const html = render(<Button>Save</Button>);
    expect(html).not.toContain("aria-busy");
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""/);
  });

  it("keeps the old buttonClassName call shape working", () => {
    const secondary = buttonClassName("secondary");
    expect(typeof secondary).toBe("string");
    expect(secondary).toContain("border-line-strong");
    expect(secondary).toContain("bg-surface");
    expect(secondary).toContain("rounded-control");
    expect(secondary).toContain("h-11");
    expect(buttonClassName("primary", "w-full")).toContain("w-full");
    expect(buttonClassName("primary")).toContain("bg-accent");
  });

  it("sizes: sm grows to 44px on touch, link has no height", () => {
    expect(buttonClassName("primary", undefined, "sm")).toContain(
      "pointer-coarse:h-11",
    );
    expect(buttonClassName("primary", undefined, "lg")).toContain("h-13");
    expect(buttonClassName("link")).not.toMatch(/\bh-\d/);
  });
});

describe("IconButton", () => {
  it("uses its label as the aria-label and hides the icon itself", () => {
    const html = render(<IconButton icon="menu" label="Open menu" />);
    expect(html).toContain('aria-label="Open menu"');
    expect(html).toContain('type="button"');
    expect(html).toContain("size-11");
    expect(html).toContain('aria-hidden="true"');
  });
});

describe("TextLink", () => {
  it("an external link opens safely and says so in both languages", () => {
    const en = render(
      <TextLink href="https://example.com" external locale="en">
        Site
      </TextLink>,
    );
    expect(en).toContain('target="_blank"');
    expect(en).toContain('rel="noopener noreferrer"');
    expect(en).toContain("(opens in a new tab)");

    const ar = render(
      <TextLink href="https://example.com" external locale="ar">
        الموقع
      </TextLink>,
    );
    expect(ar).toContain("(يفتح في تبويب جديد)");
  });

  it("an internal link has no target", () => {
    expect(render(<TextLink href="/schools">Schools</TextLink>)).not.toContain(
      "target=",
    );
  });
});

describe("Pagination", () => {
  const href = (page: number) => `/schools?page=${page}`;

  it("page 5 of 10: current marked, neighbours and ends linked, ellipses", () => {
    const html = render(
      <Pagination page={5} totalPages={10} href={href} locale="en" />,
    );
    expect(html).toContain('aria-label="Pagination"');
    expect(html).toMatch(/aria-current="page"[^>]*>5</);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    for (const n of [1, 4, 6, 10]) {
      expect(html).toContain(`href="/schools?page=${n}"`);
    }
    // Not linked: the current page and the hidden ones.
    for (const n of [5, 2, 3, 7, 8, 9]) {
      expect(html).not.toContain(`href="/schools?page=${n}"`);
    }
    expect(html.match(/<li aria-hidden="true"/g)).toHaveLength(2);
    expect(html).toContain("…");
    // Previous goes to 4, next to 6.
    expect(html).toMatch(
      /href="\/schools\?page=4"[^>]*aria-label="Previous page"|aria-label="Previous page"[^>]*href="\/schools\?page=4"/,
    );
    expect(html).toMatch(
      /href="\/schools\?page=6"[^>]*aria-label="Next page"|aria-label="Next page"[^>]*href="\/schools\?page=6"/,
    );
    expect(html).toContain('aria-label="Page 4"');
  });

  it("page 1: previous is a disabled span, not a link", () => {
    const html = render(
      <Pagination page={1} totalPages={10} href={href} locale="en" />,
    );
    expect(html).toMatch(
      /<span[^>]*aria-disabled="true"[^>]*aria-label="Previous page"|<span[^>]*aria-label="Previous page"[^>]*aria-disabled="true"/,
    );
    expect(html).not.toMatch(/<a[^>]*aria-label="Previous page"/);
    expect(html).toMatch(/<a[^>]*aria-label="Next page"/);
  });

  it("last page: next is disabled", () => {
    const html = render(
      <Pagination page={10} totalPages={10} href={href} locale="en" />,
    );
    expect(html).not.toMatch(/<a[^>]*aria-label="Next page"/);
    expect(html).toMatch(/<a[^>]*aria-label="Previous page"/);
  });

  it("renders nothing for a single page", () => {
    expect(
      render(<Pagination page={1} totalPages={1} href={href} locale="en" />),
    ).toBe("");
  });

  it("is labelled in Arabic", () => {
    const html = render(
      <Pagination page={2} totalPages={5} href={href} locale="ar" />,
    );
    expect(html).toContain('aria-label="التنقل بين الصفحات"');
    expect(html).toContain('aria-label="صفحة 3"');
  });

  it("pageWindow fills a one-page gap and elides a bigger one", () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageWindow(4, 10)).toEqual([1, 2, 3, 4, 5, null, 10]);
    expect(pageWindow(1, 10)).toEqual([1, 2, null, 10]);
  });
});

describe("Breadcrumbs", () => {
  const items = [
    { label: "Home", href: "/" },
    { label: "Schools", href: "/schools" },
    { label: "Oxford English" },
  ];

  it("marks the last item as the current page and does not link it", () => {
    const html = render(<Breadcrumbs items={items} locale="en" />);
    expect(html).toContain('aria-label="Breadcrumb"');
    expect(html).toMatch(/<span[^>]*aria-current="page"[^>]*>Oxford English</);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain('href="/schools"');
    expect(html).not.toMatch(/<a[^>]*>Oxford English/);
  });

  it("hides mirrored separators from assistive technology", () => {
    const html = render(<Breadcrumbs items={items} locale="en" />);
    expect(html).toContain("rtl:-scale-x-100");
    expect(html.match(/<li aria-hidden="true"/g)).toHaveLength(2);
  });

  it("is labelled in Arabic", () => {
    expect(render(<Breadcrumbs items={items} locale="ar" />)).toContain(
      'aria-label="مسار التنقل"',
    );
  });
});

describe("Input", () => {
  it("with an error is invalid and described by elements that exist", () => {
    const html = render(
      <Input
        label="Email"
        hint="We reply within a day"
        error="Enter an email"
      />,
    );
    expect(html).toContain('aria-invalid="true"');
    const described = /aria-describedby="([^"]+)"/.exec(html)?.[1];
    expect(described).toBeTruthy();
    const ids = described!.split(" ");
    expect(ids).toHaveLength(2);
    for (const id of ids) expect(html).toContain(`id="${id}"`);
    expect(html).toContain("Enter an email");
    expect(html).toContain("We reply within a day");
  });

  it("without an error is not invalid, and the label targets the input", () => {
    const html = render(<Input label="Email" id="email" />);
    expect(html).not.toMatch(/\saria-invalid=/);
    expect(html).not.toMatch(/\saria-describedby=/);
    expect(html).toContain('<label for="email"');
    expect(html).toContain('id="email"');
  });

  it("generates an id when none is given, shared by label and input", () => {
    const html = render(<Input label="Name" />);
    const forId = /<label for="([^"]+)"/.exec(html)?.[1];
    expect(forId).toBeTruthy();
    expect(html).toContain(`id="${forId}"`);
  });
});

describe("Select", () => {
  it("puts the chevron at the logical end and drops the native arrow", () => {
    const html = render(
      <Select label="Country" name="country">
        <option value="gb">United Kingdom</option>
      </Select>,
    );
    expect(html).toContain("appearance-none");
    expect(html).toContain("pe-10");
    expect(html).toContain("end-3");
  });
});

describe("RemovableChip", () => {
  it("names what it removes, in English and Arabic", () => {
    const en = render(<RemovableChip label="London" locale="en" href="/s" />);
    expect(en).toContain('aria-label="Remove filter: London"');
    const ar = render(<RemovableChip label="لندن" locale="ar" href="/s" />);
    expect(ar).toContain('aria-label="إزالة الفلتر: لندن"');
  });

  it("is a link with an href and a button without", () => {
    expect(render(<RemovableChip label="A" locale="en" href="/s" />)).toMatch(
      /^<a /,
    );
    expect(render(<RemovableChip label="A" locale="en" />)).toMatch(
      /^<button /,
    );
  });
});

describe("SegmentedControl", () => {
  it("is a labelled radio group that submits without JavaScript", () => {
    const html = render(
      <SegmentedControl
        name="age"
        legend="Age"
        options={[
          { value: "any", label: "Any" },
          { value: "adult", label: "Adult" },
        ]}
        defaultValue="adult"
      />,
    );
    expect(html).toContain("<fieldset");
    expect(html).toContain("<legend");
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html).toContain('name="age"');
    expect(html).toMatch(
      /value="adult"[^>]*checked=""|checked=""[^>]*value="adult"/,
    );
  });
});

describe("Stepper", () => {
  it("marks only the current step and describes every state in words", () => {
    const html = render(
      <Stepper
        locale="en"
        steps={[
          { label: "Choose", state: "done" },
          { label: "Apply", state: "current" },
          { label: "Travel", state: "upcoming" },
        ]}
      />,
    );
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain("Completed");
    expect(html).toContain("Current step");
    expect(html).toContain("Not started");
  });
});

describe("Heading, Badge, Card", () => {
  it("Heading keeps the level and the size independent", () => {
    const html = render(
      <Heading level={3} size="display">
        Title
      </Heading>,
    );
    expect(html).toMatch(/^<h3 /);
    expect(html).toContain("text-display");
  });

  it("Badge and Card use the new tokens only", () => {
    const badge = render(<Badge tone="success">Open</Badge>);
    expect(badge).toContain("bg-success-subtle");
    expect(badge).toContain("rounded-full");
    const card = render(
      <Card as="article" interactive>
        x
      </Card>,
    );
    expect(card).toMatch(/^<article /);
    expect(card).toContain("bg-surface");
    expect(card).toContain("hover:border-line-strong");
    expect(card).not.toContain("shadow");
  });
});
