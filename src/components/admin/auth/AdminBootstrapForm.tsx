"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ErrorSummary } from "@/components/ui/error-summary";
import { FORM_COPY } from "@/components/ui/form-copy";
import { FormNote } from "@/components/ui/form-note";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import type { Locale } from "@/lib/locale";

import { ADMIN_AUTH_COPY } from "./admin-auth-copy";
import { AdminEnrolment } from "./AdminEnrolment";
import { postJson } from "./post-json";
import { ServerError, focusAndSelect } from "./ServerError";

const ERROR_ID = "admin-bootstrap-error";

/**
 * Create the first administrator from an account already registered on the
 * site (D-0052). On success the person goes straight into enrolment (the setup
 * token was the proof, so no enrolment code is asked); the account is an
 * administrator in name only until it has an authenticator and has signed in at
 * /admin/login.
 */
export function AdminBootstrapForm({
  locale,
  onStage,
}: {
  locale: Locale;
  /** Told when the screen moves on, so the page's own heading can move with it. */
  onStage?: (stage: "details" | "enrol" | "recovery") => void;
}) {
  const copy = ADMIN_AUTH_COPY[locale];
  const router = useRouter();
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  // The "now an administrator" line is for the moment of the swap; once the
  // recovery codes are showing it is stale.
  const [recoveryShown, setRecoveryShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  // Raised on every submit refused for what was typed, so the summary takes focus.
  const [summaryKey, setSummaryKey] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (focusTick > 0 && errorField) focusAndSelect(errorField);
  }, [focusTick, errorField]);

  const stage = !challengeToken
    ? "details"
    : recoveryShown
      ? "recovery"
      : "enrol";
  useEffect(() => {
    onStage?.(stage);
  }, [stage, onStage]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const token = String(form.get("token") ?? "").trim();
    const problems: Record<string, string> = {};
    if (email === "") problems.email = copy.emailRequired;
    if (password === "") problems.password = copy.passwordRequired;
    if (token === "") problems.token = copy.tokenRequired;
    setFieldErrors(problems);
    setError(null);
    if (Object.keys(problems).length > 0) {
      setSummaryKey((n) => n + 1);
      return;
    }

    setPending(true);
    const result = await postJson<{ challengeToken: string }>(
      "/api/v1/admin-auth/bootstrap",
      { email, password, token },
    );
    setPending(false);
    if (result.ok) return setChallengeToken(result.data.challengeToken);
    setError(
      result.network
        ? copy.networkError
        : (result.reason && copy.errors[result.reason]) ||
            copy.bootstrapErrors[result.code] ||
            copy.errors[result.code] ||
            copy.genericError,
    );
    // Wrong details are about what was typed (the message names the token, so
    // focus goes there and its text is selected). Anything else - a wait, an
    // unavailable setup, a lost connection - belongs to no field: focus the alert.
    setErrorField(
      result.code === "unauthenticated" && !result.network
        ? "admin-bootstrap-token"
        : ERROR_ID,
    );
    setFocusTick((n) => n + 1);
  }

  // One wrapper for both screens, so the status line below is the same
  // element before and after: filling it in is what a screen reader announces.
  return (
    <div className="space-y-5">
      <p
        role="status"
        className={
          challengeToken && !recoveryShown
            ? "border-line bg-surface-sunken text-ink rounded-control border px-3 py-2.5 text-sm print:hidden"
            : "sr-only"
        }
      >
        {challengeToken && !recoveryShown ? copy.bootstrapNext : ""}
      </p>
      {challengeToken ? (
        <AdminEnrolment
          challengeToken={challengeToken}
          locale={locale}
          needsCode={false}
          focusHeading
          onDone={() => router.push("/admin/login?setup=1")}
          onExpired={() => router.push("/admin/login")}
          onAlreadyEnrolled={() => router.push("/admin/login?setup=1")}
          onRecoveryShown={() => setRecoveryShown(true)}
        />
      ) : (
        <form
          key="bootstrap"
          onSubmit={onSubmit}
          noValidate
          // Never a GET: a submit before a script has run must not put the password or token in the address.
          method="post"
          className="space-y-5"
        >
          <ErrorSummary
            title={FORM_COPY[locale].summaryTitle}
            errors={(["email", "password", "token"] as const)
              .filter((field) => fieldErrors[field])
              .map((field) => ({
                id: `admin-bootstrap-${field}`,
                message: fieldErrors[field] as string,
              }))}
            focusKey={summaryKey}
          />
          <FormNote locale={locale} />
          <Input
            id="admin-bootstrap-email"
            name="email"
            type="email"
            label={copy.bootstrapEmail}
            required
            autoComplete="username"
            inputMode="email"
            enterKeyHint="next"
            autoCapitalize="none"
            spellCheck={false}
            dir="ltr"
            error={fieldErrors.email}
          />
          <PasswordInput
            id="admin-bootstrap-password"
            name="password"
            locale={locale}
            label={copy.bootstrapPassword}
            required
            autoComplete="current-password"
            enterKeyHint="next"
            error={fieldErrors.password}
          />
          <PasswordInput
            id="admin-bootstrap-token"
            name="token"
            locale={locale}
            label={copy.bootstrapToken}
            hint={copy.bootstrapTokenHint}
            required
            // A one-time secret: the browser should neither store nor offer it.
            autoComplete="off"
            enterKeyHint="go"
            autoCapitalize="none"
            spellCheck={false}
            dir="ltr"
            error={fieldErrors.token}
            invalid={Boolean(error && errorField === "admin-bootstrap-token")}
            aria-describedby={
              error && errorField === "admin-bootstrap-token"
                ? ERROR_ID
                : undefined
            }
          />
          <ServerError id={ERROR_ID} message={error} />
          <Button type="submit" size="lg" className="w-full" loading={pending}>
            {pending ? copy.working : copy.bootstrapSubmit}
          </Button>
        </form>
      )}
    </div>
  );
}
