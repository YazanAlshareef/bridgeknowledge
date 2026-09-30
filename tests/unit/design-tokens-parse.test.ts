import { describe, expect, it } from "vitest";

import { colourTokens, normaliseHex } from "./css-tokens";

/**
 * The token tests are only as good as their parser. These pin what the parser
 * accepts and, more importantly, that it refuses to skip a colour it cannot
 * read: a token in an unreadable syntax used to be invisible to both tests.
 */
describe("design token parser", () => {
  it("reads 3, 4, 6 and 8 digit hex and normalises them", () => {
    expect(
      colourTokens(`
        --bk-a: #abc;
        --bk-b: #ABCD;
        --bk-c: #AABBCC;
        --bk-d: #aabbcc80;
        --bk-e: #aabbccff;
      `),
    ).toEqual({
      "--bk-a": "#aabbcc",
      "--bk-b": "#aabbccdd",
      "--bk-c": "#aabbcc",
      "--bk-d": "#aabbcc80",
      "--bk-e": "#aabbcc",
    });
  });

  it.each(["rgb(10 20 30)", "oklch(0.5 0.1 250)", "hsl(200 50% 50%)", "red"])(
    "fails loudly on a colour token written as %s",
    (value) => {
      expect(() => colourTokens(`--bk-new-colour: ${value};`)).toThrow(
        /--bk-new-colour/,
      );
    },
  );

  it("fails on a malformed hex literal", () => {
    expect(() => colourTokens("--bk-x: #12345;")).toThrow(/--bk-x/);
  });

  it("skips non-colour families, legacy references and var() references", () => {
    expect(
      colourTokens(`
        --bk-space-4: 1rem;
        --bk-radius-card: 1rem;
        --bk-shadow-overlay: 0 8px 24px -8px rgb(14 17 22 / 0.18);
        --bk-duration-fast: 120ms;
        --bk-ease-standard: cubic-bezier(0.2, 0, 0, 1);
        --bk-primary: var(--bk-accent);
        --bk-primary-hover: var(--bk-accent-hover);
        --bk-focus: var(--bk-accent);
        --bk-ink: #0e1116;
      `),
    ).toEqual({ "--bk-ink": "#0e1116" });
  });

  it("ignores declarations inside comments", () => {
    expect(colourTokens("/* --bk-old: rgb(1 2 3); */ --bk-ink: #000;")).toEqual(
      { "--bk-ink": "#000000" },
    );
  });

  it("returns null for a non-hex value", () => {
    expect(normaliseHex("rgb(1 2 3)")).toBeNull();
  });
});
