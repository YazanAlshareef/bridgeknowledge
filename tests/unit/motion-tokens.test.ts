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
