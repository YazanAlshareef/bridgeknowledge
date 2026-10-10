import { describe, expect, it } from "vitest";

import { AUTH_COPY } from "@/components/auth/auth-copy";
import {
  AUTH_FIELD_ORDER,
  PASSWORD_MIN_LENGTH,
  validateAuth,
} from "@/components/auth/auth-validation";
import { MIN_PASSWORD_LENGTH } from "@/server/auth/password";

const valid = {
  firstName: "Sara",
  lastName: "Alharbi",
  email: "sara@example.test",
  password: "a long enough password",
  role: "student" as const,
  schoolId: "",
  acceptTerms: true,
};

describe("PASSWORD_MIN_LENGTH", () => {
  it("is the length the server enforces", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(MIN_PASSWORD_LENGTH);
  });
});

describe("validateAuth", () => {
  it("accepts a complete registration", () => {
    expect(validateAuth("register", valid, AUTH_COPY.en)).toEqual({});
  });

  it("asks for every empty required field, by field, in the page's language", () => {
    const errors = validateAuth(
      "register",
      { ...valid, firstName: " ", lastName: "", email: "", password: "" },
      AUTH_COPY.ar,
    );
    expect(errors).toEqual({
      firstName: AUTH_COPY.ar.firstNameRequired,
      lastName: AUTH_COPY.ar.lastNameRequired,
      email: AUTH_COPY.ar.emailRequired,
      password: AUTH_COPY.ar.passwordRequired,
    });
  });

  it("rejects an email with no @, as the server does", () => {
    expect(
      validateAuth("login", { ...valid, email: "not-an-email" }, AUTH_COPY.en)
        .email,
    ).toBe(AUTH_COPY.en.emailInvalid);
  });

  it("checks the password length on sign-up only", () => {
    const short = { ...valid, password: "short" };
    expect(validateAuth("register", short, AUTH_COPY.en).password).toBe(
      AUTH_COPY.en.passwordTooShort,
    );
    // A sign-in must not reject a password for being short: the account may
    // predate the rule, and the server decides.
    expect(validateAuth("login", short, AUTH_COPY.en)).toEqual({});
  });

  it("login needs only an email and a password", () => {
    expect(
      validateAuth(
        "login",
        { ...valid, firstName: "", lastName: "" },
        AUTH_COPY.en,
      ),
    ).toEqual({});
  });

  it("a school registrant must choose a school; others need not", () => {
    expect(
      validateAuth("register", { ...valid, role: "school" }, AUTH_COPY.en)
        .schoolId,
    ).toBe(AUTH_COPY.en.schoolRequired);
    expect(
      validateAuth(
        "register",
        { ...valid, role: "school", schoolId: "abc" },
        AUTH_COPY.en,
      ),
    ).toEqual({});
  });

  it("lists fields in the order a reader meets them, so focus goes to the first", () => {
    expect(AUTH_FIELD_ORDER).toEqual([
      "schoolId",
      "firstName",
      "lastName",
      "email",
      "password",
      "terms",
    ]);
  });

  it("asks for the agree box on registration only", () => {
    const unticked = { ...valid, acceptTerms: false };
    expect(validateAuth("register", unticked, AUTH_COPY.en).terms).toBe(
      AUTH_COPY.en.termsRequired,
    );
    expect(validateAuth("login", unticked, AUTH_COPY.en)).toEqual({});
  });
});

describe("auth copy", () => {
  it("says a duplicate email one way, so the alert and the field agree", () => {
    expect(AUTH_COPY.en.emailTaken).toBe(
      "An account with that email already exists.",
    );
    expect(AUTH_COPY.ar.emailTaken).toBe(AUTH_COPY.ar.errorByCode.conflict);
  });

  it("the register panel adds to the page instead of repeating its lead and privacy line", () => {
    for (const locale of ["en", "ar"] as const) {
      const copy = AUTH_COPY[locale];
      for (const bullet of copy.registerPanel) {
        expect(bullet).not.toBe(copy.registerLead);
        // The privacy sentence starts "We collect only what an application needs".
        expect(copy.privacy.includes(bullet.replace(/[.]$/, ""))).toBe(false);
        expect(copy.registerLead.includes(bullet)).toBe(false);
      }
      expect(new Set(copy.registerPanel).size).toBe(3);
    }
  });

  it("the Arabic login panel title is the narrow 'keeps your place', not 'keeps you everything'", () => {
    expect(AUTH_COPY.ar.loginPanelTitle).toBe("حسابك يحفظ لك مكانك");
  });

  it("the Arabic copy has no em dash and every key the English has", () => {
    const en = Object.keys(AUTH_COPY.en).sort();
    expect(Object.keys(AUTH_COPY.ar).sort()).toEqual(en);
    expect(JSON.stringify(AUTH_COPY.ar)).not.toContain("—");
  });

  it("makes no claim of verification, visas or approval in the side panel", () => {
    for (const locale of ["en", "ar"] as const) {
      const text = [
        ...AUTH_COPY[locale].loginPanel,
        ...AUTH_COPY[locale].registerPanel,
      ].join(" ");
      expect(text).not.toMatch(
        /verified|guarantee|official|approved|visa in|trusted by|\d+\+|\d+%|موثّق|نضمن|رسمي/i,
      );
    }
  });
});
