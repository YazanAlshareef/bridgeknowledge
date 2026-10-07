import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { findRawMotion } from "./motion-scan";

const ROOT = process.cwd();

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(ts|tsx|css)$/.test(name)) out.push(path);
  }
  return out;
}

describe("motion scanner", () => {
  const scan = (source: string, file = "src/components/x.tsx") =>
    findRawMotion(source, file).map((v) => v.rule);

  it("passes the token durations and easings", () => {
    expect(
      scan('className="ease-standard transition-colors duration-120"'),
    ).toEqual([]);
    expect(
      scan('className="ease-emphasised transition-[opacity] duration-320"'),
    ).toEqual([]);
    expect(
      scan(
        "transition: opacity var(--bk-duration-base) var(--bk-ease-standard);",
        "a.css",
      ),
    ).toEqual([]);
  });

  it("flags a duration that is not a token", () => {
    expect(scan('className="duration-300"')).toHaveLength(1);
    expect(scan('className="duration-[250ms]"')).toHaveLength(1);
    expect(scan('className="duration-75"')).toHaveLength(1);
  });

  it("flags a built-in or arbitrary easing", () => {
    expect(scan('className="ease-out"')).toHaveLength(1);
    expect(scan('className="ease-in-out"')).toHaveLength(1);
    expect(
      scan('className="ease-[cubic-bezier(.4,0,.2,1)]"').length,
    ).toBeGreaterThan(0);
  });

  it("flags a cubic-bezier outside the token definitions", () => {
    expect(
      scan(
        "transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);",
        "a.css",
      ),
    ).toHaveLength(1);
    expect(
      scan("  --bk-ease-standard: cubic-bezier(0.2, 0, 0, 1);", "a.css"),
    ).toEqual([]);
    expect(
      scan('standard: "cubic-bezier(0.2, 0, 0, 1)"', "src/design/tokens.ts"),
    ).toEqual([]);
  });

  it("flags a literal time in CSS and in a style object", () => {
    expect(scan("transition: opacity 0.3s ease;", "a.css")).toHaveLength(1);
    expect(scan("animation: rise 600ms both;", "a.css")).toHaveLength(1);
    expect(scan("style={{ transitionDuration: '250ms' }}")).toHaveLength(1);
    expect(
      scan("transition: opacity var(--bk-duration-slow);", "a.css"),
    ).toEqual([]);
    // The reduced-motion collapse is not a design duration.
    expect(
      scan("    transition-duration: 0.01ms !important;", "a.css"),
    ).toEqual([]);
  });

  it("flags transition-all and an unknown animate utility", () => {
    expect(scan('className="transition-all"')).toHaveLength(1);
    expect(scan('className="animate-bounce"')).toHaveLength(1);
    expect(scan('className="animate-spin motion-reduce:animate-none"')).toEqual(
      [],
    );
  });

  it("does not read a stagger delay as a duration", () => {
    expect(scan("style={{ transitionDelay: `${delay}s` }}")).toEqual([]);
  });
});

describe("motion scanner: every pattern it claims to catch", () => {
  const rules = (source: string, file = "src/components/x.tsx") =>
    findRawMotion(source, file).map((v) => v.rule);
  const css = (source: string) => rules(source, "src/app/x.css");

  const caught: Array<[string, string, string?]> = [
    // [what, fixture, file]
    [
      "a multi-line CSS shorthand with a literal time",
      ".a {\n  transition:\n    opacity 250ms var(--bk-ease-standard),\n    translate 0.3s var(--bk-ease-standard);\n}",
      "x.css",
    ],
    [
      "a multi-line animation with a literal time",
      ".a {\n  animation:\n    rise\n    600ms\n    both;\n}",
      "x.css",
    ],
    [
      "a one-line rule with a literal time",
      ".a { transition: opacity 250ms var(--bk-ease-standard); }",
      "x.css",
    ],
    [
      "transition-duration in a one-line rule",
      ".a{transition-duration:300ms}",
      "x.css",
    ],
    [
      "a transition on a layout property with a token duration",
      ".a { transition: width var(--bk-duration-fast) var(--bk-ease-standard); }",
      "x.css",
    ],
    [
      "a multi-line transition on a layout property",
      ".a {\n  transition:\n    opacity var(--bk-duration-fast) var(--bk-ease-standard),\n    height var(--bk-duration-base) var(--bk-ease-standard);\n}",
      "x.css",
    ],
    [
      "transition-property on layout properties",
      ".a { transition-property: width, height; transition-duration: var(--bk-duration-fast); }",
      "x.css",
    ],
    [
      "transition: all with a token duration",
      ".a { transition: all var(--bk-duration-fast) var(--bk-ease-standard); }",
      "x.css",
    ],
    [
      "a cubic-bezier in a rule",
      ".a { transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }",
      "x.css",
    ],
    [
      "an arbitrary Tailwind animation",
      'className="animate-[wiggle_1s_ease-in-out_infinite]"',
    ],
    ["an unknown Tailwind animation", 'className="animate-bounce"'],
    [
      "a Tailwind transition on layout properties with token timing",
      'className="transition-[width,height] duration-200 ease-standard"',
    ],
    [
      "a named Tailwind transition on a layout property",
      'className="transition-width duration-200"',
    ],
    ["transition-all", 'className="transition-all duration-200"'],
    ["a duration off the scale", 'className="duration-300"'],
    ["an arbitrary duration", 'className="duration-[250ms]"'],
    ["a built-in easing", 'className="ease-out"'],
    [
      "a Web Animations call with a literal duration",
      "el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });",
    ],
    [
      "a Web Animations call with a built-in easing",
      'el.animate(keyframes, { duration: motion.duration.fast, easing: "ease-out" });',
    ],
    [
      "a style-object transition on a layout property",
      'style={{ transition: "height 120ms" }}',
    ],
    ["a style-object time literal", "style={{ transitionDuration: '250ms' }}"],
    [
      "a raw cubic-bezier in tokens.ts outside the definitions",
      'const slow = "cubic-bezier(0.4, 0, 0.2, 1)";',
      "src/design/tokens.ts",
    ],
  ];

  for (const [what, fixture, file] of caught) {
    it(`catches ${what}`, () => {
      const target = file ?? "src/components/x.tsx";
      const found = target.endsWith(".css")
        ? css(fixture)
        : rules(fixture, target);
      expect(found, fixture).not.toEqual([]);
    });
  }

  it("scans tokens.ts, exempting only the definition lines", () => {
    expect(
      rules(
        '    standard: "cubic-bezier(0.2, 0, 0, 1)",',
        "src/design/tokens.ts",
      ),
    ).toEqual([]);
    expect(
      rules('const x = "cubic-bezier(0.2, 0, 0, 1)";', "src/design/tokens.ts"),
    ).not.toEqual([]);
  });

  it("does not flag what the codebase actually writes", () => {
    const fine = [
      ".a {\n  transition:\n    opacity var(--bk-duration-base) var(--bk-ease-standard),\n    translate var(--bk-duration-base) var(--bk-ease-standard);\n}",
      ".a { transition: transform var(--bk-duration-slow) var(--bk-ease-emphasised); }",
      ".a { transition-property: opacity, transform; transition-duration: var(--bk-duration-fast); }",
      "*, ::before { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; }",
      "/* transition: width 250ms; is only a comment */ .a { color: red; }",
      ".a { view-transition-name: bk-results; }",
    ];
    for (const source of fine) expect(css(source), source).toEqual([]);
    const tsx = [
      'className="transition-[color,background-color,border-color,scale] duration-120 ease-standard"',
      'className="transition-[opacity,translate] duration-200 ease-emphasised"',
      'className="transition-colors duration-120 ease-standard"',
      'className="transition-transform duration-200"',
      'className="animate-spin motion-reduce:animate-none"',
      "// transition-all would be wrong here, so this comment says so",
      'element.style.setProperty("view-transition-name", name);',
      "el.animate(keyframes, { duration: motion.duration.fast, easing: motion.easing.standard });",
    ];
    for (const source of tsx) expect(rules(source), source).toEqual([]);
  });

  it("keeps line numbers true across comments and multi-line values", () => {
    const found = findRawMotion(
      "/* one\n two */\n.a {\n  transition:\n    opacity 250ms;\n}",
      "x.css",
    );
    expect(found.map((v) => v.line)).toEqual([4]);
  });
});

describe("motion in src/", () => {
  const files = sourceFiles(join(ROOT, "src"));

  it("finds the files it is meant to scan", () => {
    expect(files.length).toBeGreaterThan(100);
    expect(files.some((f) => f.endsWith("globals.css"))).toBe(true);
  });

  it("uses only the motion tokens for durations and easings", () => {
    const report = files.flatMap((file) =>
      findRawMotion(readFileSync(file, "utf-8"), relative(ROOT, file)).map(
        (v) => `${relative(ROOT, file)}:${v.line}  ${v.rule}  ${v.text}`,
      ),
    );
    expect(report).toEqual([]);
  });
});
