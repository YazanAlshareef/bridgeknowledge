import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ErrorSummary } from "@/components/ui/error-summary";
import { FORM_COPY } from "@/components/ui/form-copy";
import { FormNote } from "@/components/ui/form-note";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import {
  SCOPED_FORMS,
  controlsIn,
  isLabelled,
  isTextLike,
  rawPasswordFields,
} from "./form-controls-scan";

/**
 * D-0058: what each form says is required, the show-password button, the
 * input hints and the error summary. Markup here; the behaviour in a real
 * browser (focus, the toggle, aria-pressed) is `tests/e2e/forms-trust.spec.ts`.
 */

const render = (element: ReactElement) => renderToStaticMarkup(element);

describe("required and optional", () => {
  it("an optional field says so inside its label, in the page's language", () => {
    const en = render(
      <Input label="Phone" optional={FORM_COPY.en.optional} name="phone" />,
    );
    expect(en).toMatch(
      /<label[^>]*>Phone<span[^>]*> \(optional\)<\/span><\/label>/,
    );
    const ar = render(
      <Input label="الهاتف" optional={FORM_COPY.ar.optional} name="phone" />,
    );
    expect(ar).toContain(" (اختياري)</span></label>");
  });

  it("a required field carries no mark in its label and the native attribute", () => {
    const html = render(<Input label="Email" required name="email" />);
    expect(html).toMatch(/<label[^>]*>Email<\/label>/);
    expect(html).toContain("required");
    expect(html).not.toContain("optional");
  });

  it("is the same for a textarea and a select", () => {
    for (const html of [
      render(<Textarea label="Notes" optional="optional" name="n" />),
      render(
        <Select label="Level" optional="optional" name="l">
          <option>A</option>
        </Select>,
      ),
    ]) {
      expect(html).toContain(" (optional)</span></label>");
    }
  });

  it("the optional word is part of the label, so it is in the field's name", () => {
    // Inside the <label>, not beside it: a screen reader reads it with the field.
    const html = render(<Input label="Phone" optional="optional" id="p" />);
    const label = html.match(/<label for="p"[^>]*>(.*?)<\/label>/)![1];
    expect(label).toContain("optional");
  });

  it("the opening line is in both languages and says what unmarked means", () => {
    expect(render(<FormNote locale="en" />)).toContain(
      "All fields are required unless marked optional.",
    );
    expect(render(<FormNote locale="ar" />)).toContain(FORM_COPY.ar.note);
  });

  it("every labelled control in the scoped forms is required or optional", () => {
    const missing: string[] = [];
    for (const file of SCOPED_FORMS) {
      for (const control of controlsIn(file)) {
        if (!isLabelled(control)) continue;
        if (control.type && ["checkbox", "radio"].includes(control.type)) {
          continue;
        }
        if (!control.attrs.has("required") && !control.attrs.has("optional")) {
          missing.push(`${file}:${control.line} <${control.tag}>`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("input hints", () => {
  it("every text-like input in the scoped forms states autoComplete and enterKeyHint", () => {
    const missing: string[] = [];
    let seen = 0;
    for (const file of SCOPED_FORMS) {
      for (const control of controlsIn(file)) {
        if (!isTextLike(control)) continue;
        seen += 1;
        for (const attr of ["autoComplete", "enterKeyHint"]) {
          if (!control.attrs.has(attr)) {
            missing.push(`${file}:${control.line} <${control.tag}> ${attr}`);
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(15);
    expect(missing).toEqual([]);
  });

  it("every password field is a PasswordInput, so every one has the toggle", () => {
    expect(rawPasswordFields()).toEqual([]);
  });
});

describe("PasswordInput", () => {
  const html = render(
    <PasswordInput
      locale="en"
      id="pw"
      name="password"
      label="Password"
      autoComplete="current-password"
    />,
  );

  it("is a password field, hidden by default, with no script-less button", () => {
    // Rendered on the server, where nothing has hydrated: no dead button.
    expect(html).toContain('type="password"');
    expect(html).not.toContain("<button");
    expect(html).not.toContain("aria-pressed");
  });

  it("reserves the room for the button so it can arrive without moving the text", () => {
    expect(html).toContain("pe-28");
    expect(html).toContain('<div class="relative">');
  });

  it("is never capitalised, corrected or spell-checked", () => {
    expect(html).toContain('autoCapitalize="none"');
    expect(html).toContain('spellCheck="false"');
  });

  it("keeps its label wired to the field", () => {
    expect(html).toMatch(/<label for="pw"[^>]*>Password<\/label>/);
    expect(html).toContain('autoComplete="current-password"');
  });
});

describe("ErrorSummary", () => {
  const errors = [
    { id: "a-email", message: "Enter your email address." },
    { id: "a-password", message: "Enter your password." },
  ];

  it("renders nothing when there is nothing wrong", () => {
    expect(render(<ErrorSummary title="Problem" errors={[]} />)).toBe("");
  });

  it("is an alert that can take focus, with a heading and one link per field in order", () => {
    const html = render(<ErrorSummary title="Problem" errors={errors} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain("Problem");
    const links = [...html.matchAll(/<a href="#([^"]+)"[^>]*>([^<]*)<\/a>/g)];
    expect(links.map((m) => [m[1], m[2]])).toEqual([
      ["a-email", "Enter your email address."],
      ["a-password", "Enter your password."],
    ]);
  });

  it("is plain markup on the server: its links are real fragment links", () => {
    // Works without a script: the browser follows #id to the control.
    expect(render(<ErrorSummary title="P" errors={errors} />)).toContain(
      'href="#a-password"',
    );
  });
});
