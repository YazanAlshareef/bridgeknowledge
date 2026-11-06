"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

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
import { ServerError, focusAndSelect, messageFor } from "./ServerError";

type Step =
  | { name: "password" }
  | { name: "code"; challengeToken: string }
  | { name: "enrol"; challengeToken: string; needsCode: boolean };

interface Challenge {
  challengeToken: string;
  next: "totp" | "enrol";
  enrolCodeRequired: boolean;
}

const ERROR_ID = "admin-signin-error";

/**
 * Administrator sign-in (D-0052): password, then a code. No session exists
 * between the two steps; the challenge token lives in this component's memory
 * only (never in the URL or storage), so a reload starts again.
 *
 * The session itself is an httpOnly cookie set by the server; nothing here
 * ever sees it.
 */
export function AdminSignIn({
  locale,
  redirectTo,
  initialNotice,
}: {
  locale: Locale;
  redirectTo: string;
  initialNotice?: string;
}) {
  const copy = ADMIN_AUTH_COPY[locale];
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "password" });
  // Kept across "Start again" so the person does not retype it. Never the password.
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  // Raised on every submit refused for what was typed, so the summary takes focus.
  const [summaryKey, setSummaryKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(initialNotice ?? null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const fallback = { generic: copy.genericError, network: copy.networkError };
  const noticeRef = useRef<HTMLParagraphElement>(null);

  // Arriving from setup with a notice: a live region that is already in the
  // page is not read out, so focus goes to the notice itself.
  useEffect(() => {
    if (initialNotice) noticeRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After a step CHANGES, put focus on the first thing to do, so a keyboard or
  // screen-reader user is not left on a button that has just gone. Not on the
  // first paint: arriving here must not jump into the form.
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (step.name === "enrol") return; // the enrolment screen places its own focus
    // Back at the password step with something to say (setup finished, the sign-in
    // expired): focus the notice, so it is read out, rather than the email field.
    if (step.name === "password" && notice) return noticeRef.current?.focus();
    document
      .getElementById(step.name === "password" ? "admin-email" : "admin-code")
      ?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.name]);

  // After a refusal: focus the field it is about, once its message exists.
  useEffect(() => {
    if (focusTick > 0 && errorField) focusAndSelect(errorField);
  }, [focusTick, errorField]);

  function fail(message: string, field: string | null) {
    setError(message);
    setErrorField(field);
    // A refusal that is not about what the person typed (the server is not set
    // up) must not mark the field wrong or pull focus to it.
    if (field) setFocusTick((n) => n + 1);
  }

  function backToPassword(message?: string) {
    setStep({ name: "password" });
    setError(null);
    setErrorField(null);
    setNotice(message ?? null);
  }

  async function onPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const typedEmail = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const problems: Record<string, string> = {};
    if (typedEmail === "") problems.email = copy.emailRequired;
    if (password === "") problems.password = copy.passwordRequired;
    setFieldErrors(problems);
    setError(null);
    setNotice(null);
    if (Object.keys(problems).length > 0) {
      setSummaryKey((n) => n + 1);
      return;
    }

    setEmail(typedEmail);
    setPending(true);
    const result = await postJson<Challenge>("/api/v1/admin-auth/login", {
      email: typedEmail,
      password,
    });
    setPending(false);
    if (!result.ok) {
      return fail(
        messageFor(copy.errors, fallback, result),
        result.code === "unavailable" ? null : "admin-password",
      );
    }
    setStep(
      result.data.next === "enrol"
        ? {
            name: "enrol",
            challengeToken: result.data.challengeToken,
            needsCode: result.data.enrolCodeRequired,
          }
        : { name: "code", challengeToken: result.data.challengeToken },
    );
  }

  async function onCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || step.name !== "code") return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    setError(null);
    if (code.trim() === "") {
      setFieldErrors({ code: copy.codeRequired });
      setSummaryKey((n) => n + 1);
      return;
    }
    setFieldErrors({});
    setPending(true);
    const result = await postJson<{ userId: string }>(
      "/api/v1/admin-auth/verify",
      { challengeToken: step.challengeToken, code },
    );
    if (result.ok) {
      router.push(redirectTo);
      router.refresh();
      return;
    }
    setPending(false);
    if (result.reason === "challenge_expired") {
      return backToPassword(copy.errors.challenge_expired);
    }
    fail(
      messageFor(copy.errors, fallback, result),
      result.code === "unavailable" ? null : "admin-code",
    );
  }

  const ui = FORM_COPY[locale];
  const summary = (ids: Record<string, string>) => (
    <ErrorSummary
      title={ui.summaryTitle}
      errors={Object.entries(ids)
        .filter(([field]) => fieldErrors[field])
        .map(([field, id]) => ({ id, message: fieldErrors[field] as string }))}
      focusKey={summaryKey}
    />
  );
  const describe = (field: string) =>
    error && errorField === field ? ERROR_ID : undefined;
  const noticeBox = notice && (
    <p
      ref={noticeRef}
      tabIndex={-1}
      role="status"
      className="border-line bg-surface-sunken text-ink rounded-control border px-3 py-2.5 text-sm"
    >
      {notice}
    </p>
  );

  if (step.name === "enrol") {
    return (
      <AdminEnrolment
        challengeToken={step.challengeToken}
        locale={locale}
        needsCode={step.needsCode}
        focusHeading
        onDone={() => backToPassword(copy.afterEnrol)}
        onExpired={() => backToPassword(copy.errors.challenge_expired)}
        onAlreadyEnrolled={() => backToPassword(copy.errors.already_enrolled)}
        onStartAgain={() => backToPassword()}
      />
    );
  }

  if (step.name === "code") {
    return (
      <form
        // A key per step: without it React reuses the previous step's form and
        // its uncontrolled fields, and the password shows up in the code box.
        key="code"
        onSubmit={onCode}
        noValidate
        method="post"
        className="space-y-5"
      >
        <h2 className="text-h3 text-ink font-semibold">{copy.codeTitle}</h2>
        <p className="text-ink-muted text-base leading-relaxed">
          {copy.codeLead}
        </p>
        {summary({ code: "admin-code" })}
        <FormNote locale={locale} />
        <Input
          id="admin-code"
          name="code"
          label={copy.codeLabel}
          hint={copy.codeHint}
          required
          // Not numeric: this field also takes a recovery code, which has letters.
          autoComplete="one-time-code"
          enterKeyHint="go"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          error={fieldErrors.code}
          invalid={Boolean(describe("admin-code"))}
          aria-describedby={describe("admin-code")}
        />
        <ServerError id={ERROR_ID} message={error} />
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          {pending ? copy.working : copy.signIn}
        </Button>
        <Button type="button" variant="link" onClick={() => backToPassword()}>
          {copy.startAgain}
        </Button>
      </form>
    );
  }

  return (
    <form
      key="password"
      onSubmit={onPassword}
      noValidate
      // Never a GET: a submit before a script has run must not put the password in the address.
      method="post"
      className="space-y-5"
    >
      {summary({ email: "admin-email", password: "admin-password" })}
      {noticeBox}
      <FormNote locale={locale} />
      <Input
        id="admin-email"
        name="email"
        type="email"
        label={copy.email}
        required
        autoComplete="username"
        inputMode="email"
        enterKeyHint="next"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        defaultValue={email}
        error={fieldErrors.email}
      />
      <PasswordInput
        id="admin-password"
        name="password"
        locale={locale}
        label={copy.password}
        required
        autoComplete="current-password"
        enterKeyHint="go"
        error={fieldErrors.password}
        invalid={Boolean(describe("admin-password"))}
        aria-describedby={describe("admin-password")}
      />
      <ServerError id={ERROR_ID} message={error} />
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        {pending ? copy.working : copy.continue}
      </Button>
    </form>
  );
}
