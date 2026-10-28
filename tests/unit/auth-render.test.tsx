import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AuthForm } from "@/components/auth/AuthForm";
import { AuthShell } from "@/components/auth/AuthShell";
import { SchoolPicker } from "@/components/auth/SchoolPicker";
import { AUTH_COPY } from "@/components/auth/auth-copy";
import { PUBLIC_REGISTRATION_ROLES } from "@/server/domain/enums";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);
const escaped = (text: string) => text.replaceAll("'", "&#x27;");

describe("AuthForm (register)", () => {
  const html = render(<AuthForm mode="register" />);

  it("keeps every label the end-to-end tests find, tied to its control", () => {
    for (const label of ["First name", "Last name", "Email", "Password"]) {
      expect(html).toMatch(
        new RegExp(`<label for="[^"]+"[^>]*>${label}</label>`),
      );
    }
    expect(html).toContain("Create account");
  });

  it("does not offer agency sign-up, in either language", () => {
    // Closed behind AGENCY_SIGN_IN_ENABLED (D-0052).
    expect(PUBLIC_REGISTRATION_ROLES).toEqual(["student", "parent", "school"]);
    const radios = html.match(/<input type="radio"[^>]*name="role"[^>]*>/g)!;
    expect(radios).toHaveLength(3);
    expect(html).not.toContain('value="agent"');
    expect(html).not.toMatch(/counsellor or agency/i);
    const arabic = render(<AuthForm mode="register" locale="ar" />);
    expect(arabic).not.toContain('value="agent"');
    expect(arabic).not.toContain(escaped(AUTH_COPY.ar.roles.agent));
  });

  it("offers each public role as a labelled radio card, the first chosen", () => {
    const radios = html.match(/<input type="radio"[^>]*name="role"[^>]*>/g)!;
    expect(radios).toHaveLength(PUBLIC_REGISTRATION_ROLES.length);
    expect(radios[0]).toContain("checked");
    for (const role of PUBLIC_REGISTRATION_ROLES) {
      expect(html).toContain(escaped(AUTH_COPY.en.roles[role]));
    }
    expect(html).toContain("<fieldset");
    expect(html).toContain(AUTH_COPY.en.whoIsSigningUp);
    // Chosen is a border AND the radio's own dot, not colour alone.
    expect(html).toContain("has-checked:border-accent");
  });

  it("sets autocomplete on every field, and a described password rule", () => {
    expect(html).toContain('autoComplete="given-name"');
    expect(html).toContain('autoComplete="family-name"');
    expect(html).toContain('autoComplete="email"');
    expect(html).toContain('autoComplete="new-password"');
    expect(html).toContain('minLength="10"');
    const hint = escaped(AUTH_COPY.en.passwordHint);
    expect(html).toContain(hint);
    expect(html).toMatch(
      /id="auth-password"[^>]*aria-describedby="auth-password-hint"/,
    );
    expect(html).toContain('id="auth-password-hint"');
  });

  it("turns the browser's own validation off, because the page words its errors", () => {
    expect(html).toMatch(/<form[^>]*novalidate/i);
  });

  it("uses no legacy token and no raw left/right", () => {
    expect(html).not.toMatch(
      /bg-primary|text-primary|border-border-subtle|rounded-token|surface-raised|surface-muted|text-ink-inverted/,
    );
    expect(html).not.toMatch(/\b(ml|mr|pl|pr)-\d|text-(left|right)\b/);
  });

  it("renders in Arabic with Arabic labels", () => {
    const ar = render(<AuthForm mode="register" locale="ar" />);
    expect(ar).toContain(AUTH_COPY.ar.firstName);
    expect(ar).toContain(AUTH_COPY.ar.roles.student);
    expect(ar).toContain(AUTH_COPY.ar.createAccount);
  });
});

describe("the email field", () => {
  it.each(["login", "register"] as const)(
    "is left to right in Arabic too, so a long address is not clipped at its start (%s)",
    (mode) => {
      const html = render(<AuthForm mode={mode} locale="ar" />);
      expect(html).toMatch(/<input[^>]*id="auth-email"[^>]*dir="ltr"/);
    },
  );
});

describe("AuthForm (login)", () => {
  const html = render(<AuthForm mode="login" />);

  it("asks only for email and password, with sign-in autocomplete", () => {
    expect(html).toContain("Email");
    expect(html).toContain("Password");
    expect(html).not.toContain("First name");
    expect(html).not.toContain('name="role"');
    expect(html).toContain('autoComplete="username"');
    expect(html).toContain('autoComplete="current-password"');
    expect(html).not.toContain("minLength");
    expect(html).not.toContain("auth-password-hint");
    expect(html).toContain(">Sign in<");
  });
});

describe("SchoolPicker", () => {
  it("is a labelled search field with its hint, and shows a field error described by it", () => {
    const html = render(
      <SchoolPicker error="Choose the school you represent." />,
    );
    expect(html).toContain("Which school are you representing?");
    expect(html).toContain('type="search"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toMatch(/aria-describedby="[^"]*auth-school-search-error/);
    expect(html).toContain("Choose the school you represent.");
  });
});

describe("AuthShell", () => {
  const shell = (mode: "login" | "register", locale: "en" | "ar" = "en") =>
    render(
      <AuthShell
        locale={locale}
        mode={mode}
        title="A title"
        below={<span>below</span>}
      >
        <span>the form</span>
      </AuthShell>,
    );

  it.each(["login", "register"] as const)(
    "puts the form first and a three-bullet ink panel after it (%s)",
    (mode) => {
      const html = shell(mode);
      expect(html.indexOf("the form")).toBeLessThan(html.indexOf("<aside"));
      expect(html).toContain("bg-band");
      expect(html).toContain("lg:grid-cols-");
      const aside = html.slice(
        html.indexOf("<aside"),
        html.indexOf("</aside>"),
      );
      expect(aside.match(/<li[ >]/g)).toHaveLength(3);
      expect(aside).toContain('href="/how-it-works"');
      expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    },
  );

  it("says the same three things in Arabic", () => {
    const html = shell("register", "ar");
    for (const bullet of AUTH_COPY.ar.registerPanel) {
      expect(html).toContain(bullet);
    }
  });
});
