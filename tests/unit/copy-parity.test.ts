import { describe, expect, it } from "vitest";

import {
  allLocalePairs,
  exportedCopySetNames,
  posix,
  sourceFiles,
} from "./arabic-corpus";
import { leafPaths, parityGap } from "./copy-parity";
import { COPY_SETS } from "./copy-sets";
import { KNOWN_PARITY_GAPS } from "./data/copy-parity-known";

const known = KNOWN_PARITY_GAPS.map(({ file, onlyEn, onlyAr }) => ({
  file,
  onlyEn: [...onlyEn],
  onlyAr: [...onlyAr],
}));

describe("parityGap (the helper every copy test uses)", () => {
  it("passes identical shapes and reports what each side lacks", () => {
    expect(
      parityGap({
        en: { a: "x", b: ["y", "z"] },
        ar: { a: "س", b: ["ص", "ع"] },
      }),
    ).toEqual({
      onlyEn: [],
      onlyAr: [],
    });
    expect(parityGap({ en: { a: "x", b: "y" }, ar: { a: "س" } })).toEqual({
      onlyEn: [".b"],
      onlyAr: [],
    });
    expect(parityGap({ en: { a: "x" }, ar: { a: "س", c: "ع" } })).toEqual({
      onlyEn: [],
      onlyAr: [".c"],
    });
  });

  it("fails a list that is shorter in one language, and a nested key", () => {
    expect(
      parityGap({ en: { l: ["a", "b", "c"] }, ar: { l: ["أ", "ب"] } }).onlyEn,
    ).toEqual([".l[2]"]);
    expect(parityGap({ en: { a: { b: "x" } }, ar: { a: {} } }).onlyEn).toEqual([
      ".a.b",
    ]);
  });

  it("counts a function that builds a string as one leaf", () => {
    expect(leafPaths({ page: (n: number) => `${n}` })).toEqual([".page"]);
  });
});

describe("every English / Arabic copy set has the same keys in both languages", () => {
  it("registers every exported per-locale set in src/ (a new set cannot skip the check)", () => {
    const exported = sourceFiles()
      .flatMap((file) =>
        exportedCopySetNames(file).map((name) => `${posix(file)}#${name}`),
      )
      .sort();
    const registered = COPY_SETS.map((s) => `${s.file}#${s.name}`).sort();
    expect(registered).toEqual(exported);
    expect(registered.length).toBeGreaterThanOrEqual(30);
  }, 30_000);

  it("has parity in each registered set, apart from the known gaps", () => {
    const gaps = COPY_SETS.map((s) => ({
      file: s.file,
      ...parityGap(s.set),
    })).filter((g) => g.onlyEn.length > 0 || g.onlyAr.length > 0);
    expect(gaps).toEqual(known);
  }, 30_000);

  it("has parity in every { en, ar } pair in src/, including the ones inside components", () => {
    const pairs = allLocalePairs();
    expect(pairs.length).toBeGreaterThan(60); // a scan that finds nothing proves nothing
    const gaps = pairs
      .filter((p) => p.onlyEn.length > 0 || p.onlyAr.length > 0)
      .map(({ file, onlyEn, onlyAr }) => ({ file, onlyEn, onlyAr }));
    expect(gaps).toEqual(known);
  }, 30_000);
});
