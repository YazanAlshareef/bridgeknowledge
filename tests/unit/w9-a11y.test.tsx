import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorNotice } from "@/components/ui/error-notice";
import { FilterChip } from "@/components/ui/filter-chip";
import { setInertBesides } from "@/components/ui/inert-siblings";
import { pickAnchor } from "@/components/ui/menu-edge";
import { Pagination } from "@/components/ui/pagination";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SchoolCard } from "@/components/discovery/SchoolCard";
import { Sheet } from "@/components/ui/sheet";
import {
  announcedToasts,
  MAX_DANGER_TOASTS,
  raiseToast,
  ToastProvider,
  type ToastEntry,
} from "@/components/ui/toast";

/**
 * W9: accessibility fixes in the design-system primitives. Each one is a
 * behaviour a type check cannot see (a class, an attribute, a rule of a pure
 * function); axe in `tests/e2e/a11y.spec.ts` is the safety net on the pages.
 */

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf-8");

describe("target size: primary actions are 44px at every pointer", () => {
  it("the Close button of a sheet and of a dialog is the 44px size", () => {
    for (const html of [
      render(<Sheet open onClose={() => {}} title="T" locale="en" />),
      render(<Dialog open onClose={() => {}} title="T" locale="en" />),
    ]) {
      const close = html.match(/<button[^>]*aria-label="Close"[^>]*>/)?.[0];
      expect(close).toBeDefined();
      expect(close).toContain("size-11");
      expect(close).not.toContain("size-9");
    }
  });

  it("a filter chip is 36px (44px on touch) by default and 44px with size md", () => {
    const dense = render(<FilterChip name="a">One</FilterChip>);
    expect(dense).toContain("h-9");
    expect(dense).toContain("pointer-coarse:h-11");
    const primary = render(
      <FilterChip name="a" size="md">
        One
      </FilterChip>,
    );
    expect(primary).toContain("h-11");
    expect(primary).not.toContain("h-9");
  });

  it("the week presets, the compare remove button and the header actions use the 44px size", () => {
    const apply = read("src/components/discovery/CourseApply.tsx");
    expect(apply).toMatch(/<FilterChip[\s\S]*?size="md"/);
    const remove = read("src/components/discovery/RemoveSchoolButton.tsx");
    expect(remove).not.toContain('size="sm"');
    const toggle = read("src/components/ui/locale-toggle.tsx");
    expect(toggle).toContain("min-h-11");
    expect(toggle).not.toContain("min-h-9");
    const header = read("src/components/ui/site-header-view.tsx");
    expect(header).not.toMatch(/buttonClassName\("[a-z]+", undefined, "sm"\)/);
    expect(read("src/components/ui/header-cta.tsx")).not.toContain('"sm"');
  });
});

describe("landmark names", () => {
  it("a breadcrumb trail and a pager take an optional label for a page that has two", () => {
    const trail = render(
      <Breadcrumbs
        locale="en"
        label="Breadcrumb, sample"
        items={[{ label: "Home", href: "/" }, { label: "Here" }]}
      />,
    );
    expect(trail).toContain('aria-label="Breadcrumb, sample"');
    const usual = render(
      <Breadcrumbs
        locale="en"
        items={[{ label: "Home", href: "/" }, { label: "Here" }]}
      />,
    );
    expect(usual).toContain('aria-label="Breadcrumb"');

    const pager = render(
      <Pagination
        page={2}
        totalPages={5}
        locale="en"
        href={(p) => `#${p}`}
        label="Pagination, sample"
      />,
    );
    expect(pager).toContain('aria-label="Pagination, sample"');
  });
});

describe("the failure page", () => {
  it("has one h1: the second language's heading is an h2", () => {
    const html = render(<ErrorNotice digest="abc" onRetry={() => {}} />);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<h2/g)).toHaveLength(1);
  });
});

describe("SegmentedControl", () => {
  it("marks the selected segment with an accent edge, not only a hairline", () => {
    const html = render(
      <SegmentedControl
        name="sort"
        legend="Sort"
        options={[
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ]}
      />,
    );
    expect(html).toContain("peer-checked:border-accent");
    expect(html).toContain("peer-checked:inset-ring-1");
    expect(html).toContain("peer-checked:inset-ring-accent");
    // The hairline it had is a 1.3:1 edge: not a cue.
    expect(html).not.toContain("peer-checked:border-line-strong");
  });
});

describe("Menu edge", () => {
  const input = {
    triggerLeft: 100,
    triggerRight: 200,
    panelWidth: 300,
    viewportWidth: 1000,
    margin: 8,
  };

  it("keeps the edge it was asked for when the panel fits there", () => {
    expect(pickAnchor("left", input)).toBe("left");
    expect(
      pickAnchor("right", { ...input, triggerLeft: 500, triggerRight: 700 }),
    ).toBe("right");
  });

  it("flips when the panel overflows and the other edge fits", () => {
    // Anchored to the right edge of a trigger at 100..200, a 300px panel
    // would start at -100: off the screen. From its left edge it fits.
    expect(pickAnchor("right", input)).toBe("left");
    // The mirror: near the right side of the screen.
    expect(
      pickAnchor("left", {
        ...input,
        triggerLeft: 800,
        triggerRight: 900,
      }),
    ).toBe("right");
  });

  it("does not flip to an edge that overflows as well", () => {
    // 360px wide screen, a 340px panel and a trigger in the middle: neither
    // edge fits. It stays where it was asked, instead of swapping on every
    // open.
    const narrow = {
      triggerLeft: 150,
      triggerRight: 210,
      panelWidth: 340,
      viewportWidth: 360,
      margin: 8,
    };
    expect(pickAnchor("left", narrow)).toBe("left");
    expect(pickAnchor("right", narrow)).toBe("right");
  });

  it("when neither fits, chooses the edge that overflows less", () => {
    const squeezed = {
      triggerLeft: 20,
      triggerRight: 120,
      panelWidth: 330,
      viewportWidth: 360,
      margin: 8,
    };
    // left: spans 20..350 (fits within 8..352); right: spans -210..120.
    expect(pickAnchor("right", squeezed)).toBe("left");
    const wide = { ...squeezed, panelWidth: 352 };
    // left: 20..372 overflows by 20; right: -232..120 overflows by 240.
    expect(pickAnchor("right", wide)).toBe("left");
    expect(pickAnchor("left", wide)).toBe("left");
  });

  it("re-measures when the window is resized while it is open", () => {
    const source = read("src/components/ui/menu.tsx");
    expect(source).toContain('addEventListener("resize"');
    expect(source).toContain("pickAnchor");
  });
});

describe("the phone menu makes the page behind inert", () => {
  function fake(name: string, extra: Record<string, string> = {}) {
    const attributes = new Map<string, string>(Object.entries(extra));
    return {
      name,
      hasAttribute: (key: string) => attributes.has(key),
      setAttribute: (key: string, value: string) => attributes.set(key, value),
      removeAttribute: (key: string) => attributes.delete(key),
      attributes,
    };
  }

  it("sets inert on the header's siblings, not on the header, and takes it off again", () => {
    const header = fake("header");
    const skip = fake("skip");
    const main = fake("main");
    const footer = fake("footer");
    const siblings = [skip, header, main, footer];
    setInertBesides(header, siblings, true);
    expect(header.hasAttribute("inert")).toBe(false);
    for (const element of [skip, main, footer]) {
      expect(element.hasAttribute("inert")).toBe(true);
    }
    setInertBesides(header, siblings, false);
    for (const element of siblings) {
      expect(element.hasAttribute("inert")).toBe(false);
    }
  });

  it("leaves the toast region alone, and leaves alone what was already inert", () => {
    const header = fake("header");
    const toasts = fake("toasts", { "data-toast-region": "" });
    const announcer = fake("announcer", { "data-toast-announcer": "" });
    const already = fake("already", { inert: "" });
    const main = fake("main");
    const siblings = [header, toasts, announcer, already, main];
    setInertBesides(header, siblings, true);
    expect(toasts.hasAttribute("inert")).toBe(false);
    expect(announcer.hasAttribute("inert")).toBe(false);
    expect(main.hasAttribute("inert")).toBe(true);
    setInertBesides(header, siblings, false);
    // It put inert on `main` and takes it off `main`. A sibling that was
    // inert before the menu opened (a modal's doing) is not ours to clear.
    expect(main.hasAttribute("inert")).toBe(false);
    expect(already.hasAttribute("inert")).toBe(true);
  });

  it("is wired into the mobile menu's own sync", () => {
    const source = read("src/components/ui/mobile-nav.tsx");
    expect(source).toContain("setInertBesides");
  });
});

describe("toasts", () => {
  const entry = (over: Partial<ToastEntry> = {}): ToastEntry => ({
    id: 1,
    stamp: 0,
    leaving: false,
    message: "Saved",
    tone: "neutral",
    ...over,
  });

  it("caps stacked danger toasts: the oldest one is told to leave", () => {
    expect(MAX_DANGER_TOASTS).toBe(3);
    let list: ToastEntry[] = [];
    for (let id = 1; id <= 5; id++) {
      list = raiseToast(
        list,
        entry({ id, tone: "danger", message: `Failed ${id}` }),
      );
    }
    const staying = list.filter((e) => !e.leaving);
    expect(staying.map((e) => e.id)).toEqual([3, 4, 5]);
    // The newest are untouched, and each is still in the list until its
    // exit has played.
    expect(list.filter((e) => e.leaving).map((e) => e.id)).toEqual([1, 2]);
  });

  it("does not count or touch the other tones", () => {
    let list: ToastEntry[] = [entry({ id: 1, message: "One" })];
    for (let id = 2; id <= 5; id++) {
      list = raiseToast(list, entry({ id, tone: "danger", message: `D${id}` }));
    }
    list = raiseToast(list, entry({ id: 6, tone: "success", message: "Ok" }));
    expect(list.find((e) => e.id === 1)?.leaving).toBe(false);
    expect(list.find((e) => e.id === 6)?.leaving).toBe(false);
  });

  it("keeps the live text apart from the buttons: a status region of text, and a region of toasts that is not live", () => {
    const html = render(
      <ToastProvider locale="en">
        <p>page</p>
      </ToastProvider>,
    );
    // The announcer exists from the first paint, empty, polite, and hidden.
    expect(html).toMatch(
      /<div[^>]*role="status"[^>]*aria-live="polite"[^>]*data-toast-announcer|<div[^>]*data-toast-announcer[^>]*role="status"/,
    );
    expect(html).toContain("sr-only");
    // The region that holds the toasts, with their Dismiss buttons, is not it.
    const region = html.match(/<div[^>]*data-toast-region[^>]*>/)?.[0] ?? "";
    expect(region).not.toContain("role=");
    expect(region).not.toContain("aria-live");
  });

  it("announces the messages from the announcer, not from the toasts' own elements", () => {
    const source = read("src/components/ui/toast.tsx");
    expect(source).toContain("data-toast-announcer");
    // The toast element itself is not a live region: its words are spoken once.
    const item = source.slice(source.indexOf("function ToastItem"));
    expect(item).not.toContain('aria-live="polite"');
    expect(item).toContain('aria-live="off"');
  });
});

describe("forced colours", () => {
  it("a checked segment gets a thicker border when the system removes shadows", () => {
    const html = render(
      <SegmentedControl
        name="s"
        legend="S"
        options={[{ value: "a", label: "A" }]}
      />,
    );
    expect(html).toContain("forced-colors:peer-checked:border-3");
  });

  it("a solid button keeps a border when the system removes its fill", () => {
    expect(render(<Button>Go</Button>)).toContain("forced-colors:border");
    expect(
      render(<IconButton icon="x" label="Close" variant="primary" />),
    ).toContain("forced-colors:border");
  });
});

describe("the toast announcer", () => {
  const entry = (over: Partial<ToastEntry>): ToastEntry => ({
    id: 1,
    stamp: 0,
    leaving: false,
    message: "m",
    tone: "neutral",
    ...over,
  });

  it("is not atomic, so only what is added is spoken", () => {
    const html = render(
      <ToastProvider locale="en">
        <p>page</p>
      </ToastProvider>,
    );
    const announcer = html.match(/<div[^>]*data-toast-announcer[^>]*>/)?.[0];
    expect(announcer).toContain('aria-atomic="false"');
  });

  it("keeps the order toasts were raised in, even when a repeat moves in the drawn list", () => {
    let list: ToastEntry[] = [];
    list = raiseToast(list, entry({ id: 1, message: "Saved" }));
    list = raiseToast(
      list,
      entry({ id: 2, message: "Failed", tone: "danger" }),
    );
    // Saved again while still showing: it is moved to the end of the drawn list
    // and its stamp bumped, but it keeps its id.
    list = raiseToast(list, entry({ id: 3, message: "Saved" }));
    expect(list.map((e) => e.id)).toEqual([2, 1]);
    expect(announcedToasts(list).map((e) => e.id)).toEqual([1, 2]);
  });

  it("leaves out a toast that is leaving", () => {
    const list = [entry({ id: 1, leaving: true }), entry({ id: 2 })];
    expect(announcedToasts(list).map((e) => e.id)).toEqual([2]);
  });
});

describe("fonts", () => {
  it("the language toggle's word is not drawn in the Plex Arabic webfont", () => {
    const source = read("src/components/ui/locale-toggle.tsx");
    expect(source).toContain("font-system-arabic");
    const css = read("src/app/globals.css");
    expect(css).toMatch(/--font-system-arabic:/);
  });
});

describe("images", () => {
  const school = {
    id: "00000000-0000-0000-0000-000000000001",
    slug: "s",
    name: "S",
    city: { id: "c", nameEn: "C", nameAr: "م", slug: "c" },
    country: { code: "xa", nameEn: "X", nameAr: "س", slug: "x" },
    summary: "x",
    accreditations: [],
    yearFounded: null,
    prices: [],
    activeCourseCount: 1,
    coverImageUrl: "https://example.invalid/cover.jpg",
    coverImageAlt: "A",
    courseTypes: [],
    lessonsPerWeek: null,
    minEntryLevel: null,
    ageRange: null,
    weeks: null,
  } as unknown as Parameters<typeof SchoolCard>[0]["school"];

  it("only the first card's photograph is eager and high priority; the rest are lazy; all have a size", () => {
    const first = render(<SchoolCard school={school} priority />);
    expect(first).toContain('loading="eager"');
    expect(first).toContain('fetchPriority="high"');
    const later = render(<SchoolCard school={school} />);
    expect(later).toContain('loading="lazy"');
    expect(later).not.toContain("fetchPriority");
    for (const html of [first, later]) {
      expect(html).toMatch(/<img[^>]*width="800"[^>]*height="600"/);
    }
  });
});

describe("one catalogue read per request", () => {
  it("the header, the home page and the search page share one cached read", () => {
    const shared = read("src/lib/read-destinations.ts");
    expect(shared).toContain("cache(");
    for (const file of [
      "src/components/ui/site-header.tsx",
      "src/app/page.tsx",
      "src/app/schools/page.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("readDestinations()");
      expect(source, file).not.toContain("new DestinationsService()");
    }
  });
});
