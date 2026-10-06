import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");

/**
 * The docs quote wrong examples on purpose (the Tailwind v4 radius trap, the
 * legacy utility names). Left in Tailwind's scan they compile into real dead
 * rules such as `border-radius:--radius-card`, which the radius-trap guidance
 * says must not exist in the shipped CSS.
 */
describe("Tailwind source scan", () => {
  for (const path of [
    "../../docs",
    "../../.claude",
    "../../CLAUDE.md",
    "../../AGENTS.md",
  ]) {
    it(`does not scan ${path.replace("../../", "")}`, () => {
      expect(CSS).toContain(`@source not "${path}";`);
    });
  }
});
