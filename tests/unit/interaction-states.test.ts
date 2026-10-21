import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Cursors, selection, caret, autofill and tap highlight (Wave 1, D-0055).
 *
 * Tailwind v4's preflight leaves every control on the default arrow, so the
 * cursor is one base-layer rule here and nowhere else. These tests read the
 * real stylesheet and the real components; the browser side (computed cursor of
 * each control type) is `tests/e2e/interaction-states.spec.ts`.
 */

const ROOT = process.cwd();
const CSS = readFileSync(join(ROOT, "src/app/globals.css"), "utf-8");

/** Every rule in the `@layer base` block that holds the focus ring. */
function baseLayer(): string {
  const start = CSS.indexOf("@layer base {");
  expect(start, "no @layer base block in globals.css").toBeGreaterThan(-1);
  let depth = 0;
  for (let i = CSS.indexOf("{", start); i < CSS.length; i += 1) {
    if (CSS[i] === "{") depth += 1;
    if (CSS[i] === "}") {
      depth -= 1;
      if (depth === 0) return CSS.slice(start, i + 1);
    }
  }
  throw new Error("unbalanced @layer base block");
}

/** The selector list and body of the first rule whose body sets `declaration`. */
function ruleSetting(css: string, declaration: RegExp): [string, string] {
  return rulesSetting(css, declaration)[0];
}

/** Every such rule, comments removed so a selector is only a selector. */
function rulesSetting(
  css: string,
  declaration: RegExp,
): Array<[string, string]> {
  const found: Array<[string, string]> = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, selector, body] of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (declaration.test(body)) found.push([selector.trim(), body]);
  }
  if (found.length === 0) throw new Error(`no rule sets ${declaration}`);
  return found;
}

describe("the base cursor rule", () => {
  const base = baseLayer();

  it("shows a pointer on every enabled interactive element", () => {
    const [selector] = ruleSetting(base, /cursor:\s*pointer/);
    for (const needle of [
      "button",
      '[role="button"]',
      '[role="tab"]',
      "summary",
      "select",
      "a[href]",
      "label[for]",
      '[type="checkbox"]',
      '[type="radio"]',
    ]) {
      expect(selector, `pointer rule is missing ${needle}`).toContain(needle);
    }
    expect(selector).toContain(":not(:disabled");
    expect(selector).toContain('[aria-disabled="true"]');
  });

  it("shows not-allowed on a disabled control", () => {
    const [selector] = ruleSetting(base, /cursor:\s*not-allowed/);
    expect(selector).toContain(":disabled");
    expect(selector).toContain('[aria-disabled="true"]');
  });

  it("shows progress on a busy control, after the other two so it wins", () => {
    const [selector] = ruleSetting(base, /cursor:\s*progress/);
    expect(selector).toContain('[aria-busy="true"]');
    const order = ["pointer", "not-allowed", "progress"].map((value) =>
      base.search(new RegExp(`cursor:\\s*${value}`)),
    );
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
  });

  it("uses :where so a component utility is never fighting its specificity", () => {
    for (const value of ["pointer", "not-allowed", "progress"]) {
      const [selector] = ruleSetting(base, new RegExp(`cursor:\\s*${value}`));
      expect(selector.startsWith(":where("), value).toBe(true);
    }
  });
});

/** Every .ts/.tsx file under src/, as [path, text]. */
function sources(dir = join(ROOT, "src")): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sources(path));
    else if (/\.(ts|tsx)$/.test(name))
      out.push([path, readFileSync(path, "utf-8")]);
  }
  return out;
}

describe("no per-component cursor for what the base rule covers", () => {
  /**
   * The only cursor utilities that carry a meaning the base rule cannot: the
   * range field draws its border on a wrapper <div> (not a form control), so
   * the wrapper says "text" (it focuses the input) and, when disabled,
   * "not-allowed".
   */
  const ALLOWED: Record<string, RegExp[]> = {
    "src/components/ui/range-inputs.tsx": [/cursor-text/, /cursor-not-allowed/],
    // Words raised above a card's stretched link: the caret over them, while
    // the link under the rest of the card keeps its pointer.
    "src/components/ui/card.tsx": [/cursor-text/],
  };

  it("uses cursor-pointer / cursor-not-allowed only where it is allowed", () => {
    const found: string[] = [];
    for (const [path, text] of sources()) {
      const rel = path.slice(ROOT.length + 1);
      for (const [match] of text.matchAll(/(?:[a-z-]+:)*cursor-[a-z-]+/g)) {
        if (ALLOWED[rel]?.some((allowed) => allowed.test(match))) continue;
        found.push(`${rel}: ${match}`);
      }
    }
    expect(found).toEqual([]);
  });

  it("does not switch pointer events off on a loading Button", () => {
    const button = readFileSync(
      join(ROOT, "src/components/ui/button.tsx"),
      "utf-8",
    );
    expect(button).not.toMatch(/aria-busy:pointer-events-none/);
  });
});

describe("cursor cases the first pass missed (reviewer minors)", () => {
  const base = baseLayer();

  it("shows progress on a select inside a busy form (SortControl's aria-busy is on the form)", () => {
    const [selector] = ruleSetting(base, /cursor:\s*progress/);
    expect(selector).toMatch(/\[aria-busy="true"\]\s+select/);
  });

  it("shows not-allowed on a label for a disabled field, not only a wrapping one", () => {
    const [selector] = ruleSetting(base, /cursor:\s*not-allowed/);
    expect(selector).toContain("label[for]:has(~");
    expect(selector).toContain(":disabled");
    // Input and Textarea put the control next to the label; Select wraps it.
    expect(selector).toMatch(/label\[for\]:has\(~ div > select:disabled\)/);
  });

  it("gives a date or time field the text cursor and its picker button a pointer", () => {
    const [selector] = ruleSetting(base, /cursor:\s*text/);
    for (const type of ["date", "time", "datetime-local", "month", "week"]) {
      expect(selector, type).toContain(`[type="${type}"]`);
    }
    const picker = rulesSetting(base, /cursor:\s*pointer/).find(([selector]) =>
      selector.includes("::-webkit-calendar-picker-indicator"),
    );
    expect(picker, "no picker-button pointer rule").toBeDefined();
  });
});

describe("selection, caret, autofill and tap highlight", () => {
  it("draws ::selection from the selection tokens", () => {
    const [selector, body] = ruleSetting(
      CSS,
      /background(-color)?:\s*var\(--bk-sel\)/,
    );
    expect(selector).toContain("::selection");
    expect(body).toMatch(/color:\s*var\(--bk-sel-ink\)/);
  });

  it("switches the selection colours on an ink band and back on a light surface", () => {
    const band = CSS.match(
      /(\.bg-band,\s*\.bk-band,\s*\[data-band\])\s*\{([^}]*)\}/,
    );
    expect(band![2]).toMatch(/--bk-sel:\s*var\(--bk-band-accent\)/);
    expect(band![2]).toMatch(/--bk-sel-ink:\s*var\(--bk-band\)/);
    const surface = CSS.match(
      /(\.bk-surface,\s*\[data-surface\])\s*\{([^}]*)\}/,
    );
    expect(surface![2]).toMatch(/--bk-sel:\s*var\(--bk-selection\)/);
  });

  it("colours the caret with the accent, on every input and textarea", () => {
    // The rule for plain fields, not the autofill rules that also name the caret.
    const plain = rulesSetting(CSS, /caret-color:\s*var\(--bk-accent\)/).find(
      ([selector]) => !selector.includes("autofill"),
    );
    expect(plain, "no plain input/textarea caret rule").toBeDefined();
    expect(plain![0].replace(/\s+/g, " ")).toBe("input, textarea");
  });

  it("keeps an autofilled field on tokens", () => {
    const rules = rulesSetting(CSS, /-webkit-text-fill-color/);
    // The prefixed and the standard form are separate rules: one selector list
    // with a pseudo-class a browser does not know is dropped whole.
    expect(rules.map(([selector]) => selector).join("\n")).toContain(
      "input:-webkit-autofill",
    );
    expect(rules.map(([selector]) => selector).join("\n")).toContain(
      "input:autofill",
    );
    for (const [selector, body] of rules) {
      expect(
        selector.includes(":-webkit-autofill") &&
          selector.includes(":autofill"),
        "one rule holds both forms",
      ).toBe(false);
      expect(body).toMatch(/-webkit-text-fill-color:\s*var\(--bk-ink\)/);
      expect(body).toMatch(/var\(--bk-surface\)/);
    }
  });

  it("sets a tap highlight from the accent token", () => {
    const [, body] = ruleSetting(CSS, /-webkit-tap-highlight-color/);
    expect(body).toMatch(/var\(--bk-tap-highlight\)/);
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});

describe("a disabled field dims", () => {
  const field = readFileSync(join(ROOT, "src/components/ui/field.ts"), "utf-8");
  it("FIELD_BASE_CLASS dims and sinks a disabled input, select and textarea", () => {
    const base = field.match(/FIELD_BASE_CLASS =\s*"([^"]*)"/)![1];
    expect(base).toContain("disabled:opacity-70");
    expect(base).toContain("disabled:bg-surface-sunken");
  });
});
