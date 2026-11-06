/**
 * Reads the Arabic the product ships, straight from source.
 *
 * The Arabic style checks (`arabic-style.test.ts`) and the copy-parity checks
 * (`copy-parity.test.ts`) need to see every Arabic string and every English /
 * Arabic pair, including the ones inside components that no module exports. So
 * this parses `src/` with the TypeScript compiler (already a dependency) and
 * walks the syntax tree instead of grepping lines: comments are not strings,
 * and a template literal is read as text with `{}` where a value goes.
 *
 * Nothing here is imported by the app. It is test tooling.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import ts from "typescript";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");

/** Arabic letters (not the digits or punctuation of the Arabic block). */
export const ARABIC_LETTER = /[ء-يٱ-ۓ]/;

export function posix(file: string): string {
  return relative(ROOT, file).split(sep).join("/");
}

export function sourceFiles(directory = SRC): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")
      ? [full]
      : [];
  });
}

function parse(file: string): ts.SourceFile {
  return ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}

export type ArabicString = { file: string; line: number; text: string };

/**
 * Top-level declarations whose strings are *matching vocabulary* (the words a
 * complaint or a question is searched for, regex fragments), not text a person
 * reads. They deliberately contain dialect, misspellings and bare stems, and
 * must not be held to the style rules. Each is named, so a new one is a
 * visible, reviewed addition rather than a quiet exclusion.
 */
export const MATCHER_DECLARATIONS: readonly string[] = [
  "src/server/domain/complaints.ts#URGENT",
  "src/server/domain/complaints.ts#CATEGORY_WORDS",
  "src/server/domain/knowledge.ts#STOP_WORDS",
  "src/server/domain/marketing.ts#AR_VISA",
  "src/server/domain/marketing.ts#AR_NUM",
  "src/server/domain/marketing.ts#AR_PERIOD",
  "src/server/domain/marketing.ts#RULES",
];

function topLevelName(node: ts.Node, source: ts.SourceFile): string | null {
  let current: ts.Node = node;
  while (current.parent && current.parent !== source) current = current.parent;
  if (ts.isVariableStatement(current)) {
    const first = current.declarationList.declarations[0]?.name;
    return first && ts.isIdentifier(first) ? first.text : null;
  }
  return null;
}

/** Every string literal, template and JSX text with an Arabic letter in it. */
export function arabicStrings(file: string): ArabicString[] {
  const source = parse(file);
  const rel = posix(file);
  const found: ArabicString[] = [];
  const add = (node: ts.Node, text: string) => {
    if (!ARABIC_LETTER.test(text)) return;
    const name = topLevelName(node, source);
    if (name && MATCHER_DECLARATIONS.includes(`${rel}#${name}`)) return;
    const { line } = source.getLineAndCharacterOfPosition(
      node.getStart(source),
    );
    found.push({
      file: rel,
      line: line + 1,
      text: text.replace(/\s+/g, " ").trim(),
    });
  };
  const visit = (node: ts.Node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      add(node, node.text);
    } else if (ts.isTemplateExpression(node)) {
      add(
        node,
        node.head.text +
          node.templateSpans.map((s) => `{}${s.literal.text}`).join(""),
      );
      node.templateSpans.forEach((s) => visit(s.expression));
      return;
    } else if (ts.isJsxText(node)) {
      add(node, node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

export function allArabicStrings(): ArabicString[] {
  return sourceFiles().flatMap(arabicStrings);
}

/** Files under `src/` that contain at least one Arabic letter (any context). */
export function filesWithArabic(): string[] {
  return sourceFiles()
    .filter((file) => ARABIC_LETTER.test(readFileSync(file, "utf8")))
    .map(posix);
}

// -- English / Arabic pairs ---------------------------------------------------

export type LocalePair = {
  file: string;
  line: number;
  /** Dotted paths present on the English side only, then the Arabic side only. */
  onlyEn: string[];
  onlyAr: string[];
};

const keyName = (name: ts.PropertyName): string | null =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)
    ? name.text
    : null;

/** Unwrap `x satisfies T`, `x as T`, `(x)` to the expression underneath. */
function unwrap(node: ts.Expression): ts.Expression {
  let current = node;
  while (
    ts.isSatisfiesExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isParenthesizedExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

/** The paths of every leaf under a node: an object key, or an array index. */
function leafPaths(
  node: ts.Expression,
  consts: Map<string, ts.Expression>,
  path = "",
  depth = 0,
): string[] {
  const expr = unwrap(node);
  if (ts.isIdentifier(expr) && consts.has(expr.text) && depth < 6) {
    return leafPaths(consts.get(expr.text)!, consts, path, depth + 1);
  }
  if (ts.isObjectLiteralExpression(expr)) {
    return expr.properties.flatMap((property) => {
      if (ts.isSpreadAssignment(property)) {
        return leafPaths(property.expression, consts, path, depth + 1);
      }
      const name = property.name ? keyName(property.name) : null;
      if (name === null) return [];
      if (ts.isShorthandPropertyAssignment(property)) {
        const target = consts.get(name);
        return target
          ? leafPaths(target, consts, `${path}.${name}`, depth + 1)
          : [`${path}.${name}`];
      }
      if (ts.isPropertyAssignment(property)) {
        return leafPaths(
          property.initializer,
          consts,
          `${path}.${name}`,
          depth + 1,
        );
      }
      return [`${path}.${name}`]; // a method: one leaf
    });
  }
  if (ts.isArrayLiteralExpression(expr)) {
    return expr.elements.flatMap((element, index) =>
      leafPaths(element, consts, `${path}[${index}]`, depth + 1),
    );
  }
  return [path];
}

/**
 * Every object literal in `file` that has both an `en` and an `ar` property
 * (the shape of a per-locale copy set, including the small ones tucked inside a
 * component), with the leaf paths that exist on one side and not the other.
 * `en` / `ar` given as a same-file top-level `const` are followed.
 */
export function localePairs(file: string): LocalePair[] {
  const source = parse(file);
  const rel = posix(file);
  const consts = new Map<string, ts.Expression>();
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.initializer) {
        consts.set(declaration.name.text, declaration.initializer);
      }
    }
  }
  const pairs: LocalePair[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isObjectLiteralExpression(node)) {
      const side = (name: "en" | "ar"): ts.Expression | null => {
        for (const property of node.properties) {
          const propertyName = property.name ? keyName(property.name) : null;
          if (propertyName !== name) continue;
          if (ts.isPropertyAssignment(property)) return property.initializer;
          if (ts.isShorthandPropertyAssignment(property)) {
            return consts.get(name) ?? null;
          }
        }
        return null;
      };
      const en = side("en");
      const ar = side("ar");
      if (en && ar) {
        const enPaths = new Set(leafPaths(en, consts));
        const arPaths = new Set(leafPaths(ar, consts));
        pairs.push({
          file: rel,
          line:
            source.getLineAndCharacterOfPosition(node.getStart(source)).line +
            1,
          onlyEn: [...enPaths].filter((p) => !arPaths.has(p)).sort(),
          onlyAr: [...arPaths].filter((p) => !enPaths.has(p)).sort(),
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return pairs;
}

export function allLocalePairs(): LocalePair[] {
  return sourceFiles().flatMap(localePairs);
}

/**
 * Names exported from `file` that are per-locale copy sets: typed or
 * `satisfies` `Record<Locale, ...>`, or an object with `en` and `ar` keys.
 */
export function exportedCopySetNames(file: string): string[] {
  const source = parse(file);
  const names: string[] = [];
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    if (
      !statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      continue;
    }
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name) || !declaration.initializer)
        continue;
      const typed = declaration.type
        ?.getText(source)
        .startsWith("Record<Locale");
      const init = declaration.initializer;
      const satisfiesLocale =
        ts.isSatisfiesExpression(init) &&
        init.type.getText(source).startsWith("Record<Locale");
      const inner = unwrap(init);
      const hasEnAr =
        ts.isObjectLiteralExpression(inner) &&
        ["en", "ar"].every((name) =>
          inner.properties.some((p) => p.name && keyName(p.name) === name),
        );
      if (typed || satisfiesLocale || hasEnAr)
        names.push(declaration.name.text);
    }
  }
  return names;
}
