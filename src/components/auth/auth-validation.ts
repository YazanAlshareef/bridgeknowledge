import type { AuthCopy } from "./auth-copy";

/**
 * The fewest characters a new password may have. The server enforces its own
 * `MIN_PASSWORD_LENGTH` (`src/server/auth/password.ts`); that module cannot be
 * imported into the browser bundle, so the number is repeated here and
 * `tests/unit/auth-validation.test.ts` fails if the two ever differ.
 */
export const PASSWORD_MIN_LENGTH = 10;

export type AuthField =
  "schoolId" | "firstName" | "lastName" | "email" | "password" | "terms";

/** The order a reader meets the fields, which is also the order focus goes. */
export const AUTH_FIELD_ORDER: readonly AuthField[] = [
  "schoolId",
  "firstName",
  "lastName",
  "email",
  "password",
  "terms",
];

export type AuthErrors = Partial<Record<AuthField, string>>;

export interface AuthValues {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: string;
  schoolId: string;
  /** The agree-to-terms box. Only checked on registration. */
  acceptTerms: boolean;
}

/**
 * The same checks the server makes, run before the request so each mistake
 * lands next to its own field (`aria-invalid` and a described error) rather
 * than in one English sentence at the top. The server stays the authority: it
 * validates everything again, and a message it sends still reaches the page.
 *
 * A sign-in checks only that an email and a password were typed, never the
 * password's length: an account may predate the rule.
 */
export function validateAuth(
  mode: "register" | "login",
  values: AuthValues,
  copy: Pick<
    AuthCopy,
    | "firstNameRequired"
    | "lastNameRequired"
    | "emailRequired"
    | "emailInvalid"
    | "passwordRequired"
    | "passwordTooShort"
    | "schoolRequired"
    | "termsRequired"
  >,
): AuthErrors {
  const errors: AuthErrors = {};

  if (mode === "register") {
    if (values.role === "school" && !values.schoolId) {
      errors.schoolId = copy.schoolRequired;
    }
    if (!values.firstName.trim()) errors.firstName = copy.firstNameRequired;
    if (!values.lastName.trim()) errors.lastName = copy.lastNameRequired;
  }

  const email = values.email.trim();
  if (!email) errors.email = copy.emailRequired;
  else if (email.length < 3 || !email.includes("@")) {
    errors.email = copy.emailInvalid;
  }

  if (!values.password) errors.password = copy.passwordRequired;
  else if (
    mode === "register" &&
    values.password.length < PASSWORD_MIN_LENGTH
  ) {
    errors.password = copy.passwordTooShort;
  }

  if (mode === "register" && !values.acceptTerms) {
    errors.terms = copy.termsRequired;
  }

  return errors;
}
