import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  ADMIN_AUTH_COPY,
  PUBLIC_SIGN_IN_REFUSALS,
} from "@/components/admin/auth/admin-auth-copy";
import { AuthForm } from "@/components/auth/AuthForm";
import { AdminBootstrapForm } from "@/components/admin/auth/AdminBootstrapForm";
import { AdminEnrolment } from "@/components/admin/auth/AdminEnrolment";
import { AdminSignIn } from "@/components/admin/auth/AdminSignIn";
import { ServerError } from "@/components/admin/auth/ServerError";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);

/** Every string leaf of the copy, with its path. */
function leaves(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => leaves(item, `${path}[${index}]`));
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) =>
      leaves(item, path ? `${path}.${key}` : key),
    );
  }
  return [];
}

describe("administrator sign-in page", () => {
  for (const locale of ["en", "ar"] as const) {
    const copy = ADMIN_AUTH_COPY[locale];

    it(`${locale}: labels every control and keeps addresses left to right`, () => {
      const html = render(
        <AdminSignIn locale={locale} redirectTo="/admin/claims" />,
      );
      for (const label of [copy.email, copy.password]) {
        expect(html).toMatch(
          new RegExp(`<label for="[^"]+"[^>]*>${label}</label>`),
        );
      }
      expect(html).toMatch(/<form[^>]*novalidate/i);
      expect(html).toContain('autoComplete="username"');
      expect(html).toContain('autoComplete="current-password"');
      expect(html).toMatch(
        /id="admin-email"[^>]*dir="ltr"|dir="ltr"[^>]*id="admin-email"/,
      );
      expect(html).toContain(copy.continue);
    });

    it(`${locale}: the bootstrap form asks for the three things and hides the token`, () => {
      const html = render(<AdminBootstrapForm locale={locale} />);
      expect(html).toContain(copy.bootstrapEmail);
      expect(html).toContain(copy.bootstrapPassword);
      expect(html).toContain(copy.bootstrapToken);
      expect(html).toMatch(
        /type="password"[^>]*name="token"|name="token"[^>]*type="password"/,
      );
      expect(html).toContain('autoComplete="off"');
    });

    it(`${locale}: enrolment shows the steps and a labelled code field, with the key not yet known`, () => {
      const html = render(
        <AdminEnrolment
          challengeToken="x"
          locale={locale}
          needsCode={false}
          onDone={() => {}}
          onExpired={() => {}}
          onAlreadyEnrolled={() => {}}
        />,
      );
      for (const step of copy.enrolSteps) expect(html).toContain(step);
      expect(html).toContain(copy.loadingKey);
      expect(html).toContain('autoComplete="one-time-code"');
      expect(html).toMatch(
        new RegExp(
          `<label for="admin-enrol-code"[^>]*>${copy.enrolCodeLabel}</label>`,
        ),
      );
    });
  }
});

describe("administrator copy", () => {
  it("never shows a visitor a setting name, a command or the server's state", () => {
    for (const locale of ["en", "ar"] as const) {
      for (const [path, text] of leaves(ADMIN_AUTH_COPY[locale])) {
        expect(text, `${locale} ${path}`).not.toMatch(
          /ADMIN_2FA|ADMIN_BOOTSTRAP|SECURITY_LOG|admin:reset|admin:promote|reset command|environment|\.env/i,
        );
      }
    }
  });

  it("asks for the enrolment code before showing a key, when one is needed", () => {
    for (const locale of ["en", "ar"] as const) {
      const copy = ADMIN_AUTH_COPY[locale];
      const html = render(
        <AdminEnrolment
          challengeToken="x"
          locale={locale}
          needsCode
          onDone={() => {}}
          onExpired={() => {}}
          onAlreadyEnrolled={() => {}}
        />,
      );
      expect(html).toContain(copy.enrolmentCodeTitle);
      expect(html).toMatch(
        new RegExp(
          `<label for="admin-enrolment-code"[^>]*>${copy.enrolmentCodeLabel}</label>`,
        ),
      );
      expect(html).not.toContain("admin-enrol-key");
    }
  });

  it("aligns nothing with an rtl: variant (the fields are left to right on purpose)", () => {
    for (const locale of ["en", "ar"] as const) {
      const html =
        render(<AdminSignIn locale={locale} redirectTo="/admin/claims" />) +
        render(<AdminBootstrapForm locale={locale} />);
      expect(html).not.toContain("rtl:text-end");
    }
  });

  it("does not put focus anywhere on first paint", () => {
    const html = render(<AdminSignIn locale="en" redirectTo="/admin/claims" />);
    expect(html).not.toMatch(/autofocus/i);
  });

  it("has the same keys in English and Arabic", () => {
    const keys = (locale: "en" | "ar") =>
      leaves(ADMIN_AUTH_COPY[locale])
        .map(([path]) => path)
        .sort();
    expect(keys("ar")).toEqual(keys("en"));
  });

  it("is written in Arabic where it is for Arabic readers", () => {
    // Allowed to stay Latin: the names of settings and example codes, which
    // are literal things the reader types or looks up.
    const keepLatin =
      /^(codeHint|bootstrapTokenHint|errors\.admin_2fa_not_configured)$/;
    for (const [path, text] of leaves(ADMIN_AUTH_COPY.ar)) {
      if (keepLatin.test(path)) continue;
      expect(text, path).toMatch(/[؀-ۿ]/);
    }
  });

  it("makes no claim about verification, approval or compliance", () => {
    for (const locale of ["en", "ar"] as const) {
      const all = leaves(ADMIN_AUTH_COPY[locale])
        .map(([, text]) => text)
        .join(" ");
      expect(all).not.toMatch(
        /verified|certified|compliant|guarantee|approved by/i,
      );
    }
  });

  it("has the paused-agency refusal in both languages, pointing at a real page", () => {
    for (const locale of ["en", "ar"] as const) {
      expect(PUBLIC_SIGN_IN_REFUSALS[locale].agency_paused.href).toBe(
        "/support",
      );
    }
  });

  it("puts the administrator pointer in the sign-in form's static copy, and only there", () => {
    for (const locale of ["en", "ar"] as const) {
      const login = render(<AuthForm mode="login" locale={locale} />);
      expect(login).toContain('href="/admin/login"');
      expect(login).toContain(
        locale === "en"
          ? "Sign in on the administrator page"
          : "سجّل دخولك من صفحة المشرفين",
      );
      expect(
        render(<AuthForm mode="register" locale={locale} />),
      ).not.toContain("/admin/login");
    }
  });
});

describe("step forms keep their own fields", () => {
  it("every <form> in the administrator screens has a key (otherwise React reuses a previous step's form and carries its typed values over)", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const dir = join(process.cwd(), "src", "components", "admin", "auth");
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsx"))) {
      const source = readFileSync(join(dir, file), "utf8");
      for (const match of source.matchAll(/<form\b([^>]*)>/g)) {
        expect(match[1], `${file}: a <form> without a key`).toMatch(/\bkey=/);
      }
    }
  });
});

describe("small review fixes", () => {
  it("isolates the Latin sample codes in the hints, so a full stop cannot hop across them in Arabic", () => {
    for (const locale of ["en", "ar"] as const) {
      const copy = ADMIN_AUTH_COPY[locale];
      for (const hint of [copy.codeHint, copy.enrolmentCodeHint]) {
        expect(hint).toMatch(/⁦[a-z0-9-]+⁩$/);
        expect(hint).not.toMatch(/\.$/);
      }
    }
  });

  it("gives the 'back to the main sign-in' link a touch-size target", async () => {
    const { AuthSwitch } = await import("@/components/auth/AuthShell");
    const html = render(<AuthSwitch prompt="" href="/login" label="x" />);
    expect(html).toContain("pointer-coarse:min-h-11");
  });

  it("states the lockout as a range, not as the shortest wait", () => {
    for (const locale of ["en", "ar"] as const) {
      const errors = ADMIN_AUTH_COPY[locale].errors;
      expect(errors.too_many_passwords).not.toMatch(/about|قرابة/i);
      expect(errors.too_many_codes).not.toMatch(/about|قرابة/i);
    }
  });

  it("hides the explanatory text when the recovery codes are printed", () => {
    // The header and footer are print:hidden in the shared chrome; the lead and
    // the status line here are too.
    const html = render(<AdminBootstrapForm locale="en" />);
    expect(html).toContain("sr-only");
  });
});

describe("third UI review fixes", () => {
  it("the enrolment-code screen points a first administrator back to the setup page, and offers Start again", () => {
    for (const locale of ["en", "ar"] as const) {
      const copy = ADMIN_AUTH_COPY[locale];
      const html = render(
        <AdminEnrolment
          challengeToken="x"
          locale={locale}
          needsCode
          onDone={() => {}}
          onExpired={() => {}}
          onAlreadyEnrolled={() => {}}
          onStartAgain={() => {}}
        />,
      );
      expect(html).toContain('href="/admin/bootstrap"');
      expect(html).toContain(copy.enrolmentCodeBootstrap);
      expect(html).toContain(copy.enrolmentCodeBootstrapLink);
      expect(html).toContain(copy.startAgain);
    }
  });

  it("says the true thing about the enrolment code: it lasts 24 hours and works until setup is finished", () => {
    const en = ADMIN_AUTH_COPY.en;
    expect(en.enrolmentCodeLead).not.toMatch(/when this account was made/i);
    expect(en.enrolmentCodeLead).toMatch(/24 hours/);
    expect(en.enrolmentCodeLead).toMatch(/until you (finish|have finished)/i);
    expect(en.errors.enrolment_code_invalid).toMatch(/setup page/i);
    expect(ADMIN_AUTH_COPY.ar.enrolmentCodeLead).toMatch(/24/);
  });

  it("the command-line output does not say the enrolment code 'works once'", async () => {
    const { readFileSync } = await import("node:fs");
    for (const file of [
      "scripts/promote-admin.ts",
      "scripts/admin-reset-2fa.ts",
    ]) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/works once/i);
      expect(source, file).toMatch(/until (you finish|setup is finished)/i);
    }
  });

  it("does not promise a duration or a number it cannot know", () => {
    for (const locale of ["en", "ar"] as const) {
      const copy = ADMIN_AUTH_COPY[locale];
      expect(copy.enrolLead).not.toMatch(/two minutes|دقيقتين/);
      expect(copy.recoveryList).toContain("{count}");
      expect(copy.recoveryList).not.toMatch(/\b10\b|العشرة/);
    }
  });

  it("says how long to wait after too many bootstrap attempts", () => {
    for (const locale of ["en", "ar"] as const) {
      expect(ADMIN_AUTH_COPY[locale].errors.too_many_bootstrap).toMatch(
        /hour|ساعة/,
      );
    }
  });

  it("changes the heading and drops the lead as the bootstrap moves on", async () => {
    const { stageHeading } =
      await import("@/components/admin/auth/AdminBootstrap");
    for (const locale of ["en", "ar"] as const) {
      const copy = ADMIN_AUTH_COPY[locale];
      const details = stageHeading("details", copy);
      const enrol = stageHeading("enrol", copy);
      const recovery = stageHeading("recovery", copy);
      expect(details).toEqual({
        title: copy.bootstrapTitle,
        lead: copy.bootstrapLead,
      });
      for (const later of [enrol, recovery]) {
        expect(later.title).not.toBe(copy.bootstrapTitle);
        // The 'use this once' lead is stale once the account has been made.
        expect(later.lead).toBeUndefined();
      }
    }
  });

  it("limits the administrator column to the width of the public sign-in", async () => {
    const { AuthShell } = await import("@/components/auth/AuthShell");
    const html = render(
      <AuthShell
        locale="en"
        mode="login"
        title="t"
        withPanel={false}
        below={null}
      >
        x
      </AuthShell>,
    );
    expect(html).toMatch(/max-w-(lg|xl|\[3[2-6]rem\])/);
  });

  it("lays three sign-up role cards out in one column, not two with one left over", () => {
    for (const locale of ["en", "ar"] as const) {
      const html = render(<AuthForm mode="register" locale={locale} />);
      expect(html).not.toMatch(/grid gap-2 sm:grid-cols-2/);
    }
  });

  it("makes the server error focusable, so a refusal that belongs to no field can take focus", () => {
    const html = render(<ServerError id="e" message="m" />);
    expect(html).toMatch(/tabindex="-1"/i);
  });
});
