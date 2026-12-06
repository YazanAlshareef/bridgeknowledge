import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { FlightBookingDemo } from "@/components/journey/FlightBookingDemo";
import { PRESSABLE } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FilterChip, RemovableChip } from "@/components/ui/filter-chip";
import { LocaleToggle } from "@/components/ui/locale-toggle";
import { Menu } from "@/components/ui/menu";
import { MobileNav } from "@/components/ui/mobile-nav";
import { PasswordInput } from "@/components/ui/password-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet } from "@/components/ui/sheet";
import { motion } from "@/design/tokens";

import { findRawMotion } from "./motion-scan";

/**
 * Motion pass 2, steps M1, M2 and M4 of docs/design/MOTION_PLAN.md: two small
 * defects and the focus contract of every dialog caller (M1), press feedback on
 * the controls that had none (M2), and the header menus' entrance (M4).
 *
 * Nothing here can see a frame. What a browser does with these rules is read
 * in tests/e2e/motion.spec.ts; this file pins the source so a later edit cannot
 * quietly undo them.
 */

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf-8");
const CSS = read("src/app/globals.css");
const noop = () => {};

/** The `{ ... }` body of the first rule whose selector starts with `selector`. */
function rule(selector: string): string {
  const start = CSS.indexOf(selector);
  if (start < 0) throw new Error(`no ${selector} in globals.css`);
  const open = CSS.indexOf("{", start);
  return CSS.slice(open + 1, CSS.indexOf("}", open));
}

describe("M1: FlightBookingDemo does not fade on hover (D-0043)", () => {
  const html = render(
    <FlightBookingDemo
      destinationCity="Sliema"
      intendedStartDate={null}
      pending={false}
      onConfirm={async () => {}}
    />,
  );
  const options = [...html.matchAll(/<button[^>]*aria-pressed[^>]*>/g)].map(
    (m) => m[0],
  );

  it("an unselected option changes colour on hover at once: no transition beside the hover", () => {
    expect(options.length).toBeGreaterThan(0);
    for (const tag of options) {
      expect(tag).toContain("hover:bg-surface-sunken");
      expect(tag).not.toContain("transition-colors");
    }
  });

  it("the transition belongs to the selected state, which is selection and not hover", () => {
    const source = read("src/components/journey/FlightBookingDemo.tsx");
    expect(source).toMatch(
      /isSelected\s*\?\s*"[^"]*border-accent[^"]*transition-colors[^"]*duration-120[^"]*"/,
    );
  });
});

describe("M1: the backdrop leaves in step with its panel", () => {
  const closingMs = (html: string) =>
    Number(/data-closing:duration-(\d+)/.exec(html)?.[1]);
  const backdropClosingMs = (html: string) =>
    html.includes("bk-overlay-fast")
      ? motion.duration.fast
      : // `.bk-overlay::backdrop` is the base duration unless a modifier says otherwise.
        motion.duration.base;

  it("reads the backdrop's rules from the motion tokens", () => {
    expect(rule(".bk-overlay::backdrop")).toContain(
      "transition: opacity var(--bk-duration-base) var(--bk-ease-standard)",
    );
    expect(rule(".bk-overlay-fast[data-closing]::backdrop")).toMatch(
      /transition-duration:\s*var\(--bk-duration-fast\)/,
    );
  });

  it("a dialog's backdrop closes in the dialog's own closing time", () => {
    const html = render(
      <Dialog open={false} onClose={noop} title="T" locale="en" />,
    );
    expect(closingMs(html)).toBe(motion.duration.fast);
    expect(backdropClosingMs(html)).toBe(closingMs(html));
  });

  it("a sheet's backdrop closes in the sheet's own closing time", () => {
    const html = render(
      <Sheet open={false} onClose={noop} title="T" locale="en" />,
    );
    expect(closingMs(html)).toBe(motion.duration.base);
    expect(backdropClosingMs(html)).toBe(closingMs(html));
  });
});

/**
 * Focus after a Dialog or Sheet closes (plan finding F9). The hook hands focus
 * back to the opener only if it is still in the document (`finishClose`), so
 * what matters per caller is what becomes of the opener. This pins how each of
 * the eight callers answers that; it cannot run them (no DOM in this suite).
 */
describe("M1: every Dialog and Sheet caller says where focus goes", () => {
  const callers = {
    "src/components/admin/ClaimDecision.tsx": {
      how: "onClosed",
      pattern: /onClosed=\{[^}]*announce/,
    },
    "src/components/admin/agents/approval-decision.tsx": {
      how: "onClosed",
      pattern: /onClosed=\{[^}]*announce/,
    },
    "src/components/discovery/CourseApply.tsx": {
      how: "onClosed",
      pattern: /onClosed=\{onSheetClosed\}/,
    },
    "src/components/discovery/FilterPanel.tsx": {
      // The opener stays on the page, so the hook's default is enough.
      how: "opener stays",
      pattern: /aria-haspopup="dialog"/,
    },
    "src/components/journey/JourneyTimeline.tsx": {
      how: "opener stays",
      pattern: /\{asking && \(\s*<Dialog/,
    },
    "src/components/privacy/PrivacyRequests.tsx": {
      how: "named fallback",
      pattern: /status\.current\?\.focus\(\)/,
    },
  } as const;

  for (const [file, { how, pattern }] of Object.entries(callers)) {
    it(`${file.split("/").pop()}: ${how}`, () => {
      expect(read(file)).toMatch(pattern);
    });
  }

  // These two refresh the page after the dialog closes, and the button that
  // opened it is drawn only while the item is in a state that allows the
  // action (`canCancel`; the control changes with `controlState`). When the
  // refresh removes the opener, the hook has nothing to focus and nothing else
  // does: focus drops to the body. Not fixed here (outside this branch's
  // files); the test records the gap so it cannot be forgotten.
  it.todo(
    "execution-actions.tsx and agent-controls.tsx: name a focus fallback for when the refresh removes the opener",
  );
});

describe("M2: press feedback on the controls that had none", () => {
  it("PRESSABLE is the press and its transition, on the tokens, scale only", () => {
    expect(PRESSABLE).toContain("active:not-disabled:not-aria-busy:scale-97");
    expect(PRESSABLE).toContain(
      "motion-reduce:active:not-disabled:not-aria-busy:scale-100",
    );
    expect(PRESSABLE).toContain("transition-[scale]");
    expect(PRESSABLE).toContain(`duration-${motion.duration.fast}`);
    expect(PRESSABLE).toContain("ease-standard");
    expect(PRESSABLE).not.toMatch(/transition-\[[^\]]*(color|opacity)/);
    expect(findRawMotion(`className="${PRESSABLE}"`, "x.tsx")).toEqual([]);
  });

  it("a filter chip and an applied-filter chip press", () => {
    expect(render(<FilterChip name="a">A</FilterChip>)).toContain(
      "transition-[scale]",
    );
    expect(render(<FilterChip name="a">A</FilterChip>)).toContain(
      "active:not-disabled:not-aria-busy:scale-97",
    );
    for (const chip of [
      <RemovableChip key="b" label="A" locale="en" />,
      <RemovableChip key="l" label="A" locale="en" href="/schools" />,
    ]) {
      const html = render(chip);
      expect(html).toContain("transition-[scale]");
      expect(html).toContain("active:not-disabled:not-aria-busy:scale-97");
    }
  });

  it("a segmented option presses (the pressed element is its label: the radio sits over the text)", () => {
    const html = render(
      <SegmentedControl
        name="s"
        legend="L"
        options={[
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ]}
      />,
    );
    const labels = [...html.matchAll(/<label[^>]*>/g)].map((m) => m[0]);
    expect(labels).toHaveLength(2);
    for (const tag of labels) {
      expect(tag).toContain("transition-[scale]");
      expect(tag).toContain("active:not-disabled:not-aria-busy:scale-97");
    }
  });

  it("the language switch presses, and says it is busy while it works", () => {
    const html = render(<LocaleToggle locale="en" />);
    expect(html).toContain("transition-[scale]");
    expect(html).toContain("active:not-disabled:not-aria-busy:scale-97");
    // Idle: not busy, so the first paint and the no-script form are unchanged.
    expect(html).not.toContain('aria-busy="');
    expect(read("src/components/ui/locale-toggle.tsx")).toMatch(
      /aria-busy=\{busy \|\| undefined\}/,
    );
  });

  it("the password toggle presses: PRESSABLE is in the button's own className, not only imported", () => {
    // Drawn only after hydration, so check the source rather than server HTML.
    expect(read("src/components/ui/password-input.tsx")).toMatch(
      /aria-pressed=\{shown\}[\s\S]*?className=\{cn\(\s*"[^"]*",\s*PRESSABLE,?\s*\)\}/,
    );
    expect(
      render(<PasswordInput locale="en" label="Password" name="p" />),
    ).not.toContain("scale-97");
  });

  it("the toast dismiss button presses: PRESSABLE is in the button's own className", () => {
    expect(read("src/components/ui/toast.tsx")).toMatch(
      /onClick=\{dismissFromButton\}\s*className=\{cn\(\s*"[^"]*",\s*PRESSABLE,?\s*\)\}/,
    );
  });

  it("a disabled chip does not shrink", () => {
    const html = render(
      <FilterChip name="a" disabled>
        A
      </FilterChip>,
    );
    expect(html).toContain("disabled");
    expect(html).not.toContain("scale-97");
    expect(html).not.toContain("transition-[scale]");
  });

  it("a link or a menu row does not press (a full-width row should not shrink)", () => {
    expect(read("src/components/ui/menu.tsx")).not.toContain("PRESS");
    expect(read("src/components/ui/pagination.tsx")).not.toContain("PRESS");
  });
});

describe("M4: the menus enter, and the exit stays instant", () => {
  /** The no-preference block that holds the entrance rules. */
  const start = CSS.indexOf("Menu entrance");
  const block = CSS.slice(start, CSS.indexOf("Card cues"));

  it("is written in the motion section, before the scroll-linked block", () => {
    expect(start).toBeGreaterThan(CSS.indexOf("Overlay backdrop"));
    expect(start).toBeLessThan(CSS.indexOf("Scroll-linked movement (D-0045)"));
  });

  it("sits inside prefers-reduced-motion: no-preference, so reduced motion has no animation at all", () => {
    const media = block.indexOf(
      "@media (prefers-reduced-motion: no-preference)",
    );
    expect(media).toBeGreaterThan(-1);
    expect(block.indexOf("@keyframes bk-menu-in")).toBeGreaterThan(media);
    expect(block.indexOf("@keyframes bk-nav-in")).toBeGreaterThan(media);
    expect(block.indexOf("details[open] > .bk-menu-panel")).toBeGreaterThan(
      media,
    );
    expect(block.indexOf("details[open] > .bk-nav-panel")).toBeGreaterThan(
      media,
    );
  });

  it("animates opacity and translate only, from the closed look to the resting one", () => {
    const frames = [...block.matchAll(/@keyframes[^{]+\{([\s\S]*?)\n {4}\}/g)];
    expect(frames).toHaveLength(2);
    for (const [, body] of frames) {
      const props = [...body.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
      expect(new Set(props)).toEqual(new Set(["opacity", "translate"]));
      expect(body).toMatch(/translate:\s*0 -\d+px/); // block axis: no mirror
      expect(body).not.toContain("scale");
      expect(body).not.toContain("visibility");
    }
  });

  it("is timed with the tokens: 120 ms for a menu, 200 ms for the phone menu, both standard", () => {
    expect(block).toMatch(
      /\.bk-menu-panel\s*\{\s*animation:\s*bk-menu-in var\(--bk-duration-fast\) var\(--bk-ease-standard\)/,
    );
    expect(block).toMatch(
      /\.bk-nav-panel\s*\{\s*animation:\s*bk-nav-in var\(--bk-duration-base\) var\(--bk-ease-standard\)/,
    );
    expect(block).not.toMatch(/\d(ms|s)\b/);
    expect(block).not.toContain("cubic-bezier");
    expect(findRawMotion(CSS, "src/app/globals.css")).toEqual([]);
  });

  it("starts when the details opens and never hides the panel at rest", () => {
    // Keyed on [open], so every open plays it again; a closed menu has no
    // animation to restart, and nothing here sets a hidden state.
    expect(block).toContain("details[open] > .bk-menu-panel");
    // No fill mode: before and after the animation the panel is as authored.
    expect(block).not.toMatch(/animation-fill-mode|\bboth\b|\bforwards\b/);
  });

  it("a Menu panel and the phone menu panel carry the hooks", () => {
    const menu = render(
      <Menu trigger="Account">
        <a href="/x">Profile</a>
      </Menu>,
    );
    expect(menu).toMatch(/<div[^>]*class="[^"]*bk-menu-panel/);
    const nav = render(
      <MobileNav label="Menu">
        <a href="/x">Home</a>
      </MobileNav>,
    );
    expect(nav).toMatch(/<div[^>]*class="[^"]*bk-nav-panel/);
  });

  it("swaps the phone menu's icons by opacity and rotate, not by display", () => {
    const nav = render(
      <MobileNav label="Menu">
        <a href="/x">Home</a>
      </MobileNav>,
    );
    const summary = /<summary[\s\S]*?<\/summary>/.exec(nav)?.[0] ?? "";
    expect(summary).toContain("transition-[opacity,rotate]");
    expect(summary).toContain(`duration-${motion.duration.fast}`);
    expect(summary).toContain("ease-standard");
    expect(summary).toContain("motion-reduce:transition-none");
    expect(summary).toContain("group-open:opacity-0");
    expect(summary).toContain("group-open:opacity-100");
    expect(summary).toContain("group-open:rotate-90");
    // The two icons are stacked, so neither is `hidden` while the other shows.
    expect(summary).not.toMatch(/(^|[\s"])(hidden|group-open:hidden)\b/);
    expect(summary).not.toMatch(/group-open:block/);
  });
});

describe("M4: the Menu panel picks its edge before it can be painted", () => {
  const source = read("src/components/ui/menu.tsx");

  it("measures when `open` changes, not in the `toggle` event (a queued task that runs after the first paint)", () => {
    expect(source).toContain("MutationObserver");
    expect(source).toMatch(/attributeFilter:\s*\["open"\]/);
    expect(source).not.toMatch(/addEventListener\("toggle"/);
  });

  it("sets the flip on the element at once, not through a render that could land after a paint", () => {
    expect(source).toContain("toggleAttribute");
    expect(source).not.toMatch(/useState/);
    expect(
      render(
        <Menu trigger="T">
          <a href="/x">x</a>
        </Menu>,
      ),
    ).toContain("data-flipped:start-0");
  });
});
