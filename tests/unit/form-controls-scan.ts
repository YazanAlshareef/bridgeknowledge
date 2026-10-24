/**
 * A source scan behind `form-trust.test.tsx` (D-0058): which props each form
 * control in a scoped form states. It reads the JSX with the TypeScript parser,
 * so a break (a field with no `required` / `optional`, an input with no
 * `autoComplete` or `enterKeyHint`) is found without rendering anything.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";

const ROOT = join(__dirname, "..", "..");

/** The public and signed-in data-entry forms the pattern covers. */
export const SCOPED_FORMS = [
  "src/components/auth/AuthForm.tsx",
  "src/components/auth/SchoolPicker.tsx",
  "src/components/admin/auth/AdminSignIn.tsx",
  "src/components/admin/auth/AdminBootstrapForm.tsx",
  "src/components/admin/auth/AdminEnrolment.tsx",
  "src/components/discovery/CourseApply.tsx",
  "src/components/complaints/ComplaintForm.tsx",
  "src/components/support/SupportForm.tsx",
  "src/components/visa/VisaForm.tsx",
  "src/components/advisor/AdvisorForm.tsx",
  "src/components/journey/MessageThread.tsx",
  "src/components/family/FamilyLinks.tsx",
  "src/components/agents/AgentLinks.tsx",
] as const;

export interface Control {
  file: string;
  line: number;
  tag: string;
  /** Attribute names written on the element. */
  attrs: Set<string>;
  /** `type="..."` when it is a string literal. */
  type: string | null;
  /** `name="..."` when it is a string literal. */
  name: string | null;
}

const TAGS = new Set([
  "Input",
  "PasswordInput",
  "Textarea",
  "Select",
  "input",
  "textarea",
  "select",
]);

function literal(attr: ts.JsxAttribute): string | null {
  const init = attr.initializer;
  if (init && ts.isStringLiteral(init)) return init.text;
  if (
    init &&
    ts.isJsxExpression(init) &&
    init.expression &&
    ts.isStringLiteralLike(init.expression)
  ) {
    return init.expression.text;
  }
  return null;
}

export function controlsIn(file: string): Control[] {
  const source = ts.createSourceFile(
    file,
    readFileSync(join(ROOT, file), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: Control[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      if (TAGS.has(tag)) {
        const attrs = new Set<string>();
        let type: string | null = null;
        let name: string | null = null;
        for (const attr of node.attributes.properties) {
          if (!ts.isJsxAttribute(attr)) {
            attrs.add("...spread");
            continue;
          }
          const key = attr.name.getText(source);
          attrs.add(key);
          if (key === "type") type = literal(attr);
          if (key === "name") name = literal(attr);
        }
        found.push({
          file,
          line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
          tag,
          attrs,
          type,
          name,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Types whose keyboard has no Enter key to hint or no value to complete. */
const NO_HINT_TYPES = new Set([
  "checkbox",
  "radio",
  "hidden",
  "submit",
  "button",
  "file",
  "range",
  "color",
  "image",
  "reset",
]);

/** The honeypot is hidden from people and is the one field that says "off" on purpose. */
const HONEYPOT = "bkTrap";

/** A field a person types into: it needs `autoComplete` and `enterKeyHint`. */
export function isTextLike(control: Control): boolean {
  if (control.tag === "Textarea" || control.tag === "textarea") return false;
  if (control.tag === "Select" || control.tag === "select") return false;
  if (control.name === HONEYPOT) return false;
  return !(control.type && NO_HINT_TYPES.has(control.type));
}

/** A labelled field whose required / optional state must be stated. */
export function isLabelled(control: Control): boolean {
  return ["Input", "PasswordInput", "Textarea", "Select"].includes(control.tag);
}

/** Every `type="password"` written as a literal in `src/` outside the design-system page. */
export function rawPasswordFields(): string[] {
  const { execSync } =
    require("node:child_process") as typeof import("node:child_process");
  const hits = execSync(
    String.raw`grep -rnE "type=\"password\"|type: \"password\"" src --include=*.tsx || true`,
    { cwd: ROOT, encoding: "utf8" },
  );
  return hits
    .split("\n")
    .filter(Boolean)
    .filter(
      (line) =>
        !line.startsWith("src/app/dev/") &&
        !line.startsWith("src/components/ui/password-input.tsx"),
    );
}
