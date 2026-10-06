import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * W7a moved these pages and components onto the new token names. The legacy
 * aliases (`bg-primary`, `rounded-token`, ...) were removed in W7c (D-0032), and
 * `no-legacy-token-aliases.test.ts` now guards all of `src/`; this test keeps
 * the W7a files honest about the rest. Logical properties only, too:
 * a physical left or right does not mirror in Arabic.
 */
const ROOT = join(__dirname, "..", "..");
const PATHS = [
  "src/app/compare",
  "src/app/how-it-works",
  "src/app/login",
  "src/app/register",
  "src/app/admin",
  "src/components/discovery/ComparisonTable.tsx",
  "src/components/discovery/RemoveSchoolButton.tsx",
  "src/components/how-it-works",
  "src/components/auth",
  "src/components/family",
  "src/components/agents",
  "src/components/links",
  "src/components/admin",
];

function files(path: string): string[] {
  const full = join(ROOT, path);
  if (statSync(full).isFile()) return [full];
  return readdirSync(full).flatMap((entry) => files(join(path, entry)));
}

const LEGACY =
  /\b(bg|text|border|ring|outline|fill|stroke)-primary(-hover|-subtle)?\b|\bborder-border-subtle\b|\brounded-token(-lg)?\b|\bbg-surface-(raised|muted)\b|\btext-ink-inverted\b|\bFIELD_CLASS\b/;
const PHYSICAL = /\b(ml|mr|pl|pr)-\d|\btext-(left|right)\b|\bborder-(l|r)\b/;
const RAW_COLOUR = /#[0-9a-fA-F]{3,8}\b(?![^"']*["'] *\))|\brgba?\(|\bhsla?\(/;

describe("the W7a files use only the new tokens", () => {
  const all = PATHS.flatMap(files).filter((f) => /\.(ts|tsx)$/.test(f));

  it("finds the files it is meant to check", () => {
    expect(all.length).toBeGreaterThan(15);
  });

  it.each(all.map((f) => [f.slice(ROOT.length + 1), f]))(
    "%s has no legacy alias, physical side or raw colour",
    (_name, file) => {
      const source = readFileSync(file as string, "utf8");
      expect(source).not.toMatch(LEGACY);
      expect(source).not.toMatch(PHYSICAL);
      expect(source).not.toMatch(RAW_COLOUR);
    },
  );
});
