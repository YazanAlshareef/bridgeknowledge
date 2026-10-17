import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Static guards for the administrator surface (D-0052). They read the source
 * tree, so they cover a file added tomorrow without anyone editing this list.
 */

const SRC = join(process.cwd(), "src");

function walk(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const rel = (file: string) =>
  relative(process.cwd(), file).split(sep).join("/");
const read = (file: string) => readFileSync(file, "utf8");

/**
 * The source with comments and string literals blanked, so a mention of a
 * function in a comment or a string is not mistaken for a call.
 */
export function code(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:])\/\/.*$/gm, "$1 ")
    .replace(
      /`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
      '""',
    );
}

/** A real call: the identifier followed by "(" in code, not in a comment. */
export const callsFunction = (source: string, name: string) =>
  new RegExp(`(?<![\\w.])${name}\\s*\\(`).test(code(source));

describe("administrator pages", () => {
  /** The only two that an anonymous visitor may open. Each checks for itself. */
  const OPEN = new Set([
    "src/app/admin/login/page.tsx",
    "src/app/admin/bootstrap/page.tsx",
  ]);

  const pages = walk(join(SRC, "app", "admin"))
    .map(rel)
    .filter((file) => file.endsWith("/page.tsx"));

  it("finds the pages, and the two open ones exist", () => {
    expect(pages.length).toBeGreaterThan(10);
    for (const open of OPEN) expect(pages).toContain(open);
  });

  for (const page of pages.filter((file) => !OPEN.has(file))) {
    it(`${page} calls requireAdminPage`, () => {
      expect(
        callsFunction(read(join(process.cwd(), page)), "requireAdminPage"),
      ).toBe(true);
    });
  }
});

describe("the page check really looks for a call", () => {
  it("is not fooled by a comment, a string or an import", () => {
    const real = `import { requireAdminPage } from "x";\nexport default async function P() { await requireAdminPage("/a"); }`;
    expect(callsFunction(real, "requireAdminPage")).toBe(true);
    for (const fake of [
      `// requireAdminPage("/a") is called by the layout\nexport default function P() {}`,
      `/* requireAdminPage( */ export default function P() {}`,
      `/**\n * Calls requireAdminPage(returnTo).\n */\nexport default function P() {}`,
      `import { requireAdminPage } from "x";\nexport default function P() {}`,
      `export default function P() { return "requireAdminPage(x)"; }`,
      `export default function P() { return \`requireAdminPage(\${x})\`; }`,
    ]) {
      expect(callsFunction(fake, "requireAdminPage"), fake).toBe(false);
    }
  });
});

describe("the only code that makes a session", () => {
  const files = walk(SRC).map(rel);

  it("writes the sessions table in one place", () => {
    const writers = files.filter((file) =>
      /\.insert\(\s*sessions\s*\)/.test(code(read(join(process.cwd(), file)))),
    );
    expect(writers).toEqual(["src/server/auth/session-store.ts"]);
  });

  it("calls the session writer from the two services and nowhere else", () => {
    const callers = files.filter(
      (file) =>
        file !== "src/server/auth/session-store.ts" &&
        /\binsertSession\(/.test(code(read(join(process.cwd(), file)))),
    );
    expect(callers.sort()).toEqual([
      "src/server/services/admin-auth.service.ts",
      "src/server/services/auth.service.ts",
    ]);
  });

  it("keeps the public service from ever issuing an administrator's", () => {
    const source = read(join(SRC, "server", "services", "auth.service.ts"));
    // The guard sits before the write in the one private method.
    const method = source.slice(source.indexOf("private async issueSession"));
    expect(method.indexOf('role === "admin"')).toBeGreaterThan(-1);
    expect(method.indexOf('role === "admin"')).toBeLessThan(
      method.indexOf("insertSession("),
    );
    expect(method).not.toMatch(/twoFactorAt/);
  });

  it("makes an administrator session only after passing the second step", () => {
    const source = read(
      join(SRC, "server", "services", "admin-auth.service.ts"),
    );
    // Exactly one writer, and it stamps the second step.
    expect(source.match(/insertSession\(/g)).toHaveLength(1);
    expect(source).toMatch(/twoFactorAt: new Date\(\)/);
  });
});
