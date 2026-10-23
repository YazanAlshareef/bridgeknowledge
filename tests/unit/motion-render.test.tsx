import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SchoolCard } from "@/components/discovery/SchoolCard";
import { CourseCard } from "@/components/discovery/CourseCard";
import { schoolTransitionNames } from "@/components/discovery/school-transition";
import { SCHOOL_COPY } from "@/components/discovery/school-copy";
import { DISCOVERY_COPY } from "@/components/discovery/search-copy";
import { JOURNEY_COPY } from "@/components/journey/journey-copy";
import { Hero } from "@/components/home/Hero";
import { HowItWorksView } from "@/components/how-it-works/HowItWorksView";
import { buttonClassName } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { HeaderCta } from "@/components/ui/header-cta";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet } from "@/components/ui/sheet";
import {
  leaveToast,
  raiseToast,
  TOAST_EXIT_MS,
  type ToastEntry,
} from "@/components/ui/toast";
import { transitionMs } from "@/components/ui/use-modal-dialog";
import { MaskedHeading } from "@/components/visual/MaskedHeading";
import { motion } from "@/design/tokens";

import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { course } from "./school-page-fixtures";

const schoolFixture: SchoolSearchResult = {
  id: "00000000-0000-0000-0000-000000000001",
  slug: "motion-test-school",
  name: "Motion Test School",
  city: {
    id: "00000000-0000-0000-0000-000000000002",
    nameEn: "Test City",
    nameAr: "مدينة الاختبار",
    slug: "test-city",
  },
  country: {
    code: "xa",
    nameEn: "Test Country",
    nameAr: "بلد الاختبار",
    slug: "test-country",
  },
  summary: "A fixture school.",
  accreditations: [],
  yearFounded: 2001,
  prices: [{ currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 }],
  activeCourseCount: 3,
  coverImageUrl: null,
  coverImageAlt: null,
  courseTypes: ["general_english"],
  lessonsPerWeek: { min: 15, max: 20 },
  minEntryLevel: "A2",
  ageRange: { min: 16, max: null },
  weeks: { min: 2, max: null },
};

const pathname = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => pathname.current,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf-8");
const CSS = read("src/app/globals.css");

/** The body of the `@media (...)` block that starts at `header`. */
function mediaBlock(header: string): string {
  const start = CSS.indexOf(header);
  if (start < 0) throw new Error(`no ${header} in globals.css`);
  let depth = 0;
  for (let i = CSS.indexOf("{", start); i < CSS.length; i += 1) {
    if (CSS[i] === "{") depth += 1;
    if (CSS[i] === "}") {
      depth -= 1;
      if (depth === 0) return CSS.slice(start, i + 1);
    }
  }
  throw new Error("unbalanced block");
}

describe("MaskedHeading", () => {
  it("is one heading whose text is exactly the title, with the words wrapped", () => {
    const html = render(
      <MaskedHeading
        level={1}
        size="display"
        text="Study English abroad"
        id="t"
      />,
    );
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain('id="t"');
    expect(html.replace(/<[^>]+>/g, "")).toBe("Study English abroad");
    expect(html.match(/class="bk-mask-word"/g)).toHaveLength(3);
    // Real spaces between the words, so it reads and selects as a sentence.
    expect(html).toContain("</span></span> <span");
  });

  it("is visible without a script: the server never adds the hidden or revealed class", () => {
    const html = render(
      <MaskedHeading level={1} text="Study English abroad" />,
    );
    expect(html).not.toContain("bk-mask-ready");
    expect(html).not.toContain("bk-mask-in");
    expect(html).not.toMatch(/opacity|visibility|hidden/);
  });

  it("splits Arabic by word, keeping punctuation with its word", () => {
    const html = render(
      <MaskedHeading level={1} text="ادرس الإنجليزي بالخارج، وأنت فاهم" />,
    );
    expect(html.match(/class="bk-mask-word"/g)).toHaveLength(5);
    expect(html).toContain(">بالخارج،<");
  });

  it("renders plain text for Arabic mixed with Latin, which a word split would reorder", () => {
    const html = render(
      <MaskedHeading level={1} text="ادرس في University of London" />,
    );
    expect(html).not.toContain("bk-mask-word");
    expect(html).toContain("University of London");
  });

  it("is used for the homepage headline and the how-it-works hero, and no other h1", () => {
    const home = render(
      <Hero
        locale="en"
        catalogue={{ countries: [], courseTypes: [], currencies: [] } as never}
      />,
    );
    expect(home).toContain("bk-mask-word");
    expect(render(<HowItWorksView locale="en" />)).toContain("bk-mask-word");
    // The school page and the list of schools keep a plain h1.
    const card = render(<SchoolCard school={schoolFixture} />);
    expect(card).not.toContain("bk-mask");
  });
});

describe("headline mask CSS", () => {
  it("hides and moves words only inside prefers-reduced-motion: no-preference", () => {
    const allowed = mediaBlock(
      "@media (prefers-reduced-motion: no-preference) {\n  .bk-mask-ready",
    );
    expect(allowed).toContain("translateY(140%)");
    // Outside that block nothing sets the hidden transform.
    const outside = CSS.replace(allowed, "");
    expect(outside).not.toMatch(/translateY\(140%\)/);
    expect(outside).not.toMatch(
      /\.bk-mask-ready[^{]*\{[^}]*(opacity|visibility)/,
    );
  });

  it("times the rise with the motion tokens", () => {
    const block = mediaBlock(
      "@media (prefers-reduced-motion: no-preference) {\n  .bk-mask-ready",
    );
    expect(block).toContain("var(--bk-duration-slow)");
    expect(block).toContain("var(--bk-ease-emphasised)");
    expect(block).toContain("var(--bk-duration-fast) / 3");
  });
});

describe("view transitions CSS", () => {
  it("never names an element in a stylesheet (names are set by script, per transition)", () => {
    expect(CSS).not.toMatch(/^\s*view-transition-name\s*:/m);
  });

  it("cross-fades the results and the root at the fast duration, and a morph at the slow one", () => {
    const block = mediaBlock(
      "@media (prefers-reduced-motion: no-preference) {\n  ::view-transition-group(*)",
    );
    expect(block).toMatch(
      /::view-transition-group\(\*\)\s*\{\s*animation-duration:\s*var\(--bk-duration-slow\)/,
    );
    expect(block).toMatch(
      /::view-transition-group\(bk-results\)\s*\{\s*animation-duration:\s*var\(--bk-duration-fast\)/,
    );
  });

  it("is switched off under reduced motion", () => {
    const block = mediaBlock(
      "@media (prefers-reduced-motion: reduce) {\n  ::view-transition-group",
    );
    expect(block).toContain("::view-transition-old(*)");
    expect(block).toMatch(/animation:\s*none/);
  });

  it("leaves no view-transition-name in server-rendered markup", () => {
    expect(render(<SchoolCard school={schoolFixture} />)).not.toContain(
      "view-transition-name",
    );
  });

  it("names a school's card and header from its id, uniquely and as valid identifiers", () => {
    const a = schoolTransitionNames("11111111-aaaa-4bbb-8ccc-000000000001");
    const b = schoolTransitionNames("11111111-aaaa-4bbb-8ccc-000000000002");
    expect(a.media).not.toBe(b.media);
    expect(a.name).not.toBe(a.media);
    for (const name of [a.media, a.name, b.media, b.name]) {
      expect(name).toMatch(/^bk-school-[A-Za-z0-9_-]+-(media|name)$/);
    }
    expect(schoolTransitionNames("a b;c").media).toBe("bk-school-abc-media");
  });
});

describe("press and hover feedback", () => {
  it("a button presses with scale only, at the fast duration and standard easing", () => {
    const classes = buttonClassName("primary");
    expect(classes).toContain("active:not-disabled:not-aria-busy:scale-97");
    expect(classes).toContain("motion-reduce:active:not-disabled:scale-100");
    // Only the press is animated. Hover changes colour at once: a button that
    // fades between its two colours is one of the marks of a generated site.
    expect(classes).toContain("transition-[scale]");
    expect(classes).not.toMatch(/transition-\[[^\]]*(color|opacity)/);
    expect(classes).toContain(`duration-${motion.duration.fast}`);
    expect(classes).toContain("ease-standard");
    expect(classes).not.toContain("transition-all");
  });

  it("a text-style link button does not press", () => {
    expect(buttonClassName("link")).not.toContain("scale-97");
  });

  it("an icon button presses too", () => {
    expect(render(<IconButton icon="x" label="Close" />)).toContain(
      "active:not-disabled:not-aria-busy:scale-97",
    );
  });

  it("the school card's cue is decoration: aria-hidden, in the card, drawn only by CSS on hover", () => {
    const html = render(<SchoolCard school={schoolFixture} />);
    expect(html).toContain("bk-cue-host");
    expect(html).toMatch(
      /<p aria-hidden="true" class="bk-cue[^"]*">View school</,
    );
    const arabic = render(<SchoolCard school={schoolFixture} locale="ar" />);
    expect(arabic).toContain("شوف المعهد");
  });

  it("the cue is not drawn at all without a hover pointer, and appears on hover or keyboard focus", () => {
    expect(CSS).toMatch(/\.bk-cue\s*\{\s*display:\s*none;\s*\}/);
    const hover = mediaBlock(
      "@media (hover: hover) and (pointer: fine) {\n  .bk-cue",
    );
    expect(hover).toContain(".bk-cue-host:hover .bk-cue");
    expect(hover).toContain(".bk-cue-host:has(:focus-visible) .bk-cue");
    // The slide mirrors with the page direction.
    expect(hover).toContain("var(--bk-flip)");
  });

  it("the course card's button carries an arrow that nudges", () => {
    const html = render(
      <CourseCard course={course()} courseHref="/schools/x/courses/y" />,
    );
    expect(html).toContain("bk-cue-host");
    expect(html).toContain("bk-nudge");
    // It is always there: a touch screen loses nothing.
    expect(html).toContain("View course");
  });
});

describe("HeaderCta", () => {
  beforeEach(() => {
    pathname.current = "/";
  });

  it("is outlined on the homepage, where the hero's search is the primary action", () => {
    const html = render(<HeaderCta locale="en">Create account</HeaderCta>);
    expect(html).toContain('href="/register"');
    expect(html).toContain("border-line-strong");
    expect(html).not.toContain("bg-accent");
  });

  it("is outlined on the Arabic homepage too, and links to the Arabic sign-up", () => {
    pathname.current = "/ar";
    const html = render(<HeaderCta locale="ar">إنشاء حساب</HeaderCta>);
    expect(html).toContain('href="/ar/register"');
    expect(html).toContain("border-line-strong");
    expect(html).not.toContain("bg-accent");
  });

  it("is the solid primary action on every other page", () => {
    pathname.current = "/schools";
    const html = render(<HeaderCta locale="en">Create account</HeaderCta>);
    expect(html).toContain("bg-accent");
  });
});

describe("toast list", () => {
  const entry = (over: Partial<ToastEntry> = {}): ToastEntry => ({
    id: 1,
    message: "Saved",
    tone: "neutral",
    stamp: 0,
    leaving: false,
    ...over,
  });

  it("does not stack the same toast: the one showing restarts instead", () => {
    const first = [entry()];
    const next = raiseToast(first, entry({ id: 2 }));
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe(1);
    expect(next[0].stamp).toBe(1);
  });

  it("moves the restarted toast to the end, so the list ends on the latest event", () => {
    // save, unsave, save, unsave: the page is left unsaved, and the last toast
    // standing must say so.
    let list: ToastEntry[] = [];
    const saved = (id: number) => entry({ id, message: "School saved" });
    const removed = (id: number) => entry({ id, message: "Removed" });
    list = raiseToast(list, saved(1));
    list = raiseToast(list, removed(2));
    list = raiseToast(list, saved(3));
    list = raiseToast(list, removed(4));
    expect(list.map((e) => e.message)).toEqual(["School saved", "Removed"]);
    expect(list.map((e) => e.stamp)).toEqual([1, 1]);
  });

  it("stacks a different message or tone", () => {
    expect(
      raiseToast([entry()], entry({ id: 2, message: "Removed" })),
    ).toHaveLength(2);
    expect(
      raiseToast([entry()], entry({ id: 2, tone: "danger" })),
    ).toHaveLength(2);
  });

  it("shows a fresh toast when the same one is already leaving", () => {
    const next = raiseToast([entry({ leaving: true })], entry({ id: 2 }));
    expect(next).toHaveLength(2);
  });

  it("marks one toast as leaving without touching the others", () => {
    const list = [entry(), entry({ id: 2, message: "Other" })];
    const next = leaveToast(list, 2);
    expect(next.map((e) => e.leaving)).toEqual([false, true]);
  });

  it("words every toast the same way: no full stop, in English and Arabic", () => {
    const messages = [
      JOURNEY_COPY.en.submittedToast,
      JOURNEY_COPY.en.withdrawnToast,
      JOURNEY_COPY.ar.submittedToast,
      JOURNEY_COPY.ar.withdrawnToast,
      SCHOOL_COPY.en.errors.priceChangedToast,
      SCHOOL_COPY.ar.errors.priceChangedToast,
      DISCOVERY_COPY.en.save.savedToast,
      DISCOVERY_COPY.en.save.removedToast,
      DISCOVERY_COPY.ar.save.savedToast,
      DISCOVERY_COPY.ar.save.removedToast,
    ];
    for (const message of messages) {
      expect(message, message).not.toMatch(/[.。]$/);
    }
  });

  it("keeps a confirmation for six seconds", () => {
    expect(read("src/components/ui/toast.tsx")).toMatch(
      /const AUTO_DISMISS_MS = 6000;/,
    );
  });

  it("keeps the exit time and the exit class on the same token", () => {
    expect(TOAST_EXIT_MS).toBe(motion.duration.fast);
    const source = read("src/components/ui/toast.tsx");
    expect(source).toContain(`data-leaving:duration-${motion.duration.fast}`);
    expect(source).toContain("data-leaving:translate-y-2");
    expect(source).toContain("data-leaving:opacity-0");
  });

  it("only transforms and fades", () => {
    const source = read("src/components/ui/toast.tsx");
    expect(source).toContain("transition-[opacity,translate]");
  });
});

describe("dialog and sheet motion", () => {
  const noop = () => {};

  it("a dialog fades and scales (from 95%, never from nothing) in and out", () => {
    const html = render(
      <Dialog open={false} onClose={noop} title="T" locale="en" />,
    );
    expect(html).toContain("bk-overlay");
    expect(html).toContain("starting:open:scale-95");
    expect(html).toContain("data-closing:scale-95");
    expect(html).toContain("data-closing:opacity-0");
    expect(html).not.toContain("scale-0");
    expect(html).toContain("motion-reduce:transition-none");
  });

  it("a sheet slides from the bottom on a phone and the inline end from sm, mirrored by --bk-flip", () => {
    const html = render(
      <Sheet open={false} onClose={noop} title="T" locale="en" />,
    );
    expect(html).toContain("starting:open:translate-y-full");
    expect(html).toContain("data-closing:translate-y-full");
    expect(html).toContain(
      "sm:starting:open:translate-x-[calc(100%*var(--bk-flip))]",
    );
    expect(html).toContain(
      "sm:data-closing:translate-x-[calc(100%*var(--bk-flip))]",
    );
    // The old direction override is gone: it did not follow the element's own
    // direction.
    expect(html).not.toContain("rtl:sm:starting");
    expect(html).toContain("motion-reduce:transition-none");
  });

  it("fades the backdrop in and out with opacity only", () => {
    expect(CSS).toMatch(/\.bk-overlay::backdrop\s*\{[^}]*opacity:\s*1/);
    expect(CSS).toMatch(
      /\.bk-overlay\[data-closing\]::backdrop\s*\{\s*opacity:\s*0/,
    );
    expect(CSS).toMatch(
      /@starting-style\s*\{\s*\.bk-overlay\[open\]::backdrop/,
    );
  });

  it("reads the exit time from the computed transition, so reduced motion is 0", () => {
    expect(transitionMs("0.2s", "0s")).toBe(200);
    expect(transitionMs("120ms, 320ms", "0s")).toBe(320);
    expect(transitionMs("0s", "0s")).toBe(0);
    expect(transitionMs("0.01ms", "0s")).toBeLessThan(1);
    expect(transitionMs("", "")).toBe(0);
    expect(transitionMs("0.2s", "0.05s")).toBe(250);
  });
});
