"use client";

import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ErrorSummary } from "@/components/ui/error-summary";
import { Input } from "@/components/ui/input";
import { CHOICE_ROW_CLASS } from "@/components/ui/field";
import { FORM_COPY } from "@/components/ui/form-copy";
import { FormNote } from "@/components/ui/form-note";
import type { Locale } from "@/lib/locale";

import { ADMIN_AUTH_COPY } from "./admin-auth-copy";
import { postJson } from "./post-json";
import { ServerError, focusAndSelect, messageFor } from "./ServerError";

interface Started {
  secret: string;
  otpauthUri: string;
}

const ERROR_ID = "admin-enrol-error";

/**
 * First-time setup of the authenticator, then the recovery codes (shown once).
 * It issues no session: when the person confirms they saved the codes,
 * `onDone` sends them back to the password step.
 *
 * Used by the sign-in (an administrator with no authenticator, who must first
 * enter the one-time enrolment code) and by the bootstrap (the first
 * administrator, whose setup token already was the proof).
 */
export function AdminEnrolment({
  challengeToken,
  locale,
  needsCode,
  focusHeading = false,
  onDone,
  onExpired,
  onAlreadyEnrolled,
  onRecoveryShown,
  onStartAgain,
}: {
  challengeToken: string;
  locale: Locale;
  /** True when the one-time enrolment code must be entered before the key is shown. */
  needsCode: boolean;
  /** Move focus to the heading when this appears (after the bootstrap form). */
  focusHeading?: boolean;
  onDone: () => void;
  /** The challenge is gone (expired or used up): start again from the password. */
  onExpired: () => void;
  /** This account already has an authenticator: there is nothing to set up. */
  onAlreadyEnrolled: () => void;
  /** The recovery codes are on screen (so a caller can clear stale status text). */
  onRecoveryShown?: () => void;
  /** Back to the password step, keeping the email (offered on the enrolment-code screen). */
  onStartAgain?: () => void;
}) {
  const copy = ADMIN_AUTH_COPY[locale];
  const [started, setStarted] = useState<Started | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  // Raised on every submit refused for what was typed, so the summary takes focus.
  const [summaryKey, setSummaryKey] = useState(0);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const asked = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const fallback = { generic: copy.genericError, network: copy.networkError };

  const fail = (message: string, field: string) => {
    setError(message);
    setErrorField(field);
    setFocusTick((n) => n + 1);
  };

  // Focus the field a refusal is about, once its message has rendered.
  useEffect(() => {
    if (focusTick > 0 && errorField) focusAndSelect(errorField);
  }, [focusTick, errorField]);

  // Without a code to enter, ask for the key once. The server returns the same
  // key if it is asked again, so this is safe to repeat.
  useEffect(() => {
    if (needsCode || asked.current) return;
    asked.current = true;
    void postJson<Started>("/api/v1/admin-auth/enrol/start", {
      challengeToken,
    }).then((result) => {
      if (result.ok) return setStarted(result.data);
      if (result.reason === "challenge_expired") return onExpired();
      if (result.reason === "already_enrolled") return onAlreadyEnrolled();
      fail(messageFor(copy.errors, fallback, result), "admin-enrol-code");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeToken, needsCode]);

  useEffect(() => {
    if (focusHeading) headingRef.current?.focus();
  }, [focusHeading]);

  useEffect(() => {
    if (recovery) {
      headingRef.current?.focus();
      onRecoveryShown?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recovery]);

  // The enrolment-code form has just given way to the key: the button that had
  // focus is gone, so put focus on the heading of what replaced it.
  useEffect(() => {
    if (started && needsCode) headingRef.current?.focus();
  }, [started, needsCode]);

  async function onEnrolmentCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const enrolmentCode = String(
      new FormData(event.currentTarget).get("enrolmentCode") ?? "",
    );
    setError(null);
    if (enrolmentCode.trim() === "") {
      setFieldError(copy.codeRequired);
      setSummaryKey((n) => n + 1);
      return;
    }
    setFieldError(undefined);
    setPending(true);
    const result = await postJson<Started>("/api/v1/admin-auth/enrol/start", {
      challengeToken,
      enrolmentCode,
    });
    setPending(false);
    if (result.ok) {
      setStarted(result.data);
      return;
    }
    if (result.reason === "challenge_expired") return onExpired();
    if (result.reason === "already_enrolled") return onAlreadyEnrolled();
    fail(messageFor(copy.errors, fallback, result), "admin-enrolment-code");
  }

  async function onConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    setError(null);
    if (code.trim() === "") {
      setFieldError(copy.codeRequired);
      setSummaryKey((n) => n + 1);
      return;
    }
    setFieldError(undefined);
    setPending(true);
    const result = await postJson<{ recoveryCodes: string[] }>(
      "/api/v1/admin-auth/enrol/complete",
      { challengeToken, code },
    );
    setPending(false);
    if (result.ok) return setRecovery(result.data.recoveryCodes);
    if (result.reason === "challenge_expired") return onExpired();
    fail(messageFor(copy.errors, fallback, result), "admin-enrol-code");
  }

  async function copyAll() {
    try {
      await navigator.clipboard.writeText((recovery ?? []).join("\n"));
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  const summary = (id: string) => (
    <ErrorSummary
      title={FORM_COPY[locale].summaryTitle}
      errors={fieldError ? [{ id, message: fieldError }] : []}
      focusKey={summaryKey}
    />
  );
  const describe = (field: string) =>
    error && errorField === field ? ERROR_ID : undefined;

  if (recovery) {
    return (
      <div className="space-y-5">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-h3 text-ink font-semibold"
        >
          {copy.recoveryTitle}
        </h2>
        <p className="text-ink-muted text-base leading-relaxed print:hidden">
          {copy.recoveryLead}
        </p>
        <p className="border-warning bg-warning-subtle text-ink rounded-control border px-3 py-2.5 text-sm print:hidden">
          {copy.recoveryWarn}
        </p>
        <ul
          aria-label={copy.recoveryList.replace(
            "{count}",
            String(recovery.length),
          )}
          dir="ltr"
          className="bg-surface-sunken rounded-control grid grid-cols-1 gap-2 p-4 font-mono text-base sm:grid-cols-2"
        >
          {recovery.map((code) => (
            <li key={code} className="text-ink break-all">
              {code}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3 print:hidden">
          <Button type="button" variant="secondary" onClick={copyAll}>
            {copy.copyAll}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => window.print()}
          >
            {copy.print}
          </Button>
        </div>
        <p
          role="status"
          className={
            copyState === "idle"
              ? "sr-only"
              : copyState === "failed"
                ? "text-danger text-sm print:hidden"
                : "text-ink-muted text-sm print:hidden"
          }
        >
          {copyState === "copied"
            ? copy.copied
            : copyState === "failed"
              ? copy.copyFailed
              : ""}
        </p>
        <label className={`${CHOICE_ROW_CLASS} print:hidden`}>
          <input
            type="checkbox"
            className="accent-accent size-5 shrink-0"
            checked={saved}
            onChange={(event) => setSaved(event.target.checked)}
          />
          <span>{copy.savedCheck}</span>
        </label>
        <Button
          type="button"
          size="lg"
          className="w-full print:hidden"
          disabled={!saved}
          onClick={onDone}
        >
          {copy.goToSignIn}
        </Button>
      </div>
    );
  }

  if (needsCode && !started) {
    return (
      <form
        key="enrolment-code"
        onSubmit={onEnrolmentCode}
        noValidate
        method="post"
        className="space-y-5"
      >
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-h3 text-ink font-semibold"
        >
          {copy.enrolmentCodeTitle}
        </h2>
        <p className="text-ink-muted text-base leading-relaxed">
          {copy.enrolmentCodeLead}
        </p>
        <p className="text-ink-muted text-base leading-relaxed">
          {copy.enrolmentCodeBootstrap}{" "}
          <a
            href="/admin/bootstrap"
            className="text-accent hover:text-accent-hover inline-flex min-h-6 items-center underline underline-offset-4 pointer-coarse:min-h-11"
          >
            {copy.enrolmentCodeBootstrapLink}
          </a>
        </p>
        {summary("admin-enrolment-code")}
        <FormNote locale={locale} />
        <Input
          id="admin-enrolment-code"
          name="enrolmentCode"
          label={copy.enrolmentCodeLabel}
          hint={copy.enrolmentCodeHint}
          required
          // A secret the owner hands over, not a code the browser could know.
          autoComplete="off"
          enterKeyHint="go"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          error={fieldError}
          invalid={Boolean(describe("admin-enrolment-code"))}
          aria-describedby={describe("admin-enrolment-code")}
        />
        <ServerError id={ERROR_ID} message={error} />
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          {pending ? copy.working : copy.enrolmentCodeSubmit}
        </Button>
        {onStartAgain && (
          <Button type="button" variant="link" onClick={onStartAgain}>
            {copy.startAgain}
          </Button>
        )}
      </form>
    );
  }

  const groups = started ? (started.secret.match(/.{1,4}/g) ?? []) : [];

  return (
    <form
      key="confirm"
      onSubmit={onConfirm}
      noValidate
      method="post"
      className="space-y-5"
    >
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-h3 text-ink font-semibold"
      >
        {copy.enrolTitle}
      </h2>
      <p className="text-ink-muted text-base leading-relaxed">
        {copy.enrolLead}
      </p>
      <ol className="text-ink list-decimal space-y-2 ps-5 text-base leading-relaxed">
        {copy.enrolSteps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>

      <div>
        <p className="text-ink mb-1 text-sm font-medium">{copy.keyLabel}</p>
        {started ? (
          <>
            <p
              dir="ltr"
              data-testid="admin-enrol-key"
              className="bg-surface-sunken text-ink rounded-control px-3 py-3 font-mono text-lg tracking-wide select-all"
            >
              {/* A wrap may fall between groups of four, never inside one. */}
              {groups.map((group, index) => (
                <Fragment key={index}>
                  {index > 0 && " "}
                  <span className="inline-block whitespace-nowrap">
                    {group}
                  </span>
                </Fragment>
              ))}
            </p>
            <p className="text-ink-muted mt-2 text-sm">{copy.keyNote}</p>
            <p className="mt-2 text-sm">
              <a
                href={started.otpauthUri}
                className="text-accent hover:text-accent-hover inline-flex min-h-6 items-center underline underline-offset-4 pointer-coarse:min-h-11"
              >
                {copy.linkLabel}
              </a>
            </p>
          </>
        ) : (
          <p role="status" className="text-ink-muted text-sm">
            {copy.loadingKey}
          </p>
        )}
      </div>

      {summary("admin-enrol-code")}
      <FormNote locale={locale} />
      <Input
        id="admin-enrol-code"
        name="code"
        label={copy.enrolCodeLabel}
        required
        // Six digits and nothing else, so the number pad is right here.
        inputMode="numeric"
        autoComplete="one-time-code"
        enterKeyHint="go"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        error={fieldError}
        invalid={Boolean(describe("admin-enrol-code"))}
        aria-describedby={describe("admin-enrol-code")}
      />
      <ServerError id={ERROR_ID} message={error} />
      <Button
        type="submit"
        size="lg"
        className="w-full"
        loading={pending}
        disabled={!started}
      >
        {pending ? copy.working : copy.confirm}
      </Button>
    </form>
  );
}
