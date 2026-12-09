import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FlightBookingDemo } from "@/components/journey/FlightBookingDemo";
import { buttonClassName, PRESS } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { iconButtonClassName } from "@/components/ui/icon-button";
import { Menu } from "@/components/ui/menu";
import { Sheet } from "@/components/ui/sheet";
import { motion } from "@/design/tokens";

import { findRawMotion } from "./motion-scan";

/**
 * Motion pass 2, step M1 of docs/design/MOTION_PLAN.md: two small defects (the
 * dialog backdrop cut off on close, a hover fade in FlightBookingDemo), the
 * press that did not honour reduced motion, the focus contract of every Dialog
 * and Sheet caller, and the Menu's edge choice. Nothing here can see a frame;
 * what a browser does with these rules is read in tests/e2e/motion-m1.spec.ts.
 */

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

describe("FlightBookingDemo does not fade on hover (D-0043)", () => {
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

describe("the backdrop leaves in step with its panel", () => {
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
    expect(findRawMotion(CSS, "src/app/globals.css")).toEqual([]);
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

describe("the press honours reduced motion", () => {
  it("the override has the press's own selector, so it is not out-ranked by it", () => {
    expect(PRESS).toContain("active:not-disabled:not-aria-busy:scale-97");
    expect(PRESS).toContain(
      "motion-reduce:active:not-disabled:not-aria-busy:scale-100",
    );
  });

  it("Button and IconButton wear it", () => {
    expect(buttonClassName("primary")).toContain(
      "motion-reduce:active:not-disabled:not-aria-busy:scale-100",
    );
    expect(iconButtonClassName()).toContain(
      "motion-reduce:active:not-disabled:not-aria-busy:scale-100",
    );
  });
});

/**
 * Focus after a Dialog or Sheet closes (plan finding F9). The hook hands focus
 * back to the opener only if it is still in the document (`finishClose`), so
 * what matters per caller is what becomes of the opener. This pins how each
 * caller answers that; it cannot run them (no DOM in this suite). The Filters
 * sheet is also driven in a browser (tests/e2e/motion-m1.spec.ts).
 */
describe("every Dialog and Sheet caller says where focus goes", () => {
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

  // TRACKED ACCESSIBILITY GAP. These two refresh the page after the dialog
  // closes, and the button that opened it is drawn only while the item is in a
  // state that allows the action (`canCancel`; the control changes with
  // `controlState`). When the refresh removes the opener, the hook has nothing
  // to focus and nothing else does: focus drops to the body. Not fixed on this
  // branch; recorded so it is not forgotten.
  it.todo(
    "execution-actions.tsx and agent-controls.tsx: name a focus fallback for when the refresh removes the opener",
  );
});

describe("the Menu picks its edge before it can be painted", () => {
  const source = read("src/components/ui/menu.tsx");

  it("measures when `open` changes, not in the `toggle` event (a queued task that can run after a paint)", () => {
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

  // M1 added no entrance. This branch adds one (M4, held for the owner), so the
  // old "no animation" guard is gone here; tests/unit/motion-pass2.test.tsx
  // covers the keyframes. Restore the guard if M4 is dropped.
});
