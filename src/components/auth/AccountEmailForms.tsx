"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { ErrorSummary } from "@/components/ui/error-summary";
import { FORM_COPY } from "@/components/ui/form-copy";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { TextLink } from "@/components/ui/text-link";
import type { Locale } from "@/lib/locale";

import {
  ACCOUNT_EMAIL_COPY,
  type AccountEmailCopy,
} from "./account-email-copy";
import { PASSWORD_MIN_LENGTH } from "./auth-validation";

/**
 * The three forms an email link leads to (D-0071). Each posts to the API and
 * shows the outcome in place; none of them ever sees a session token.
 *
 * The link's token travels in the URL fragment (`#token=…`), which the browser
 * never sends to a server. It is read once here, then removed from the address
 * bar, so it is not left in history or picked up by a screenshot.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function useLinkToken(): string | null | undefined {
  // undefined: not read yet (first render, and the server render).
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const match = /(?:^#|&)token=([A-Za-z0-9_-]+)/.exec(window.location.hash);
    // Read once on mount: the fragment exists only in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(match?.[1] ?? null);
    if (match) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }, []);
  return token;
}

/** The server's refusal, in the page's language. */
async function messageFor(
  response: Response,
  copy: AccountEmailCopy,
): Promise<string> {
  const payload = await response.json().catch(() => null);
  if (payload?.error?.details?.reason === "link_invalid")
    return copy.linkInvalid;
  if (payload?.error?.code === "rate_limited") return copy.rateLimited;
  if (payload?.error?.code === "unavailable") return copy.unavailable;
  return copy.genericError;
}

function Alert({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="border-danger bg-danger-subtle text-ink rounded-control flex items-start gap-2 border px-3 py-2.5 text-sm"
    >
      <Icon
        name="alert-triangle"
        size={18}
        className="text-danger mt-0.5 shrink-0"
      />
      <span>{children}</span>
    </p>
  );
}

function Done({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="status" className="space-y-3">
      <p className="text-ink flex items-center gap-2 font-medium">
        <Icon name="check" size={18} className="text-success shrink-0" />
        {title}
      </p>
      <div className="text-ink-muted space-y-3 text-base leading-relaxed">
        {children}
      </div>
    </div>
  );
}

async function post(url: string, body?: unknown): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
}

export function ForgotPasswordForm({
  locale,
  validMinutes,
}: {
  locale: Locale;
  validMinutes: number;
}) {
  const copy = ACCOUNT_EMAIL_COPY[locale];
  const ui = FORM_COPY[locale];
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [summaryKey, setSummaryKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    const email = String(
      new FormData(event.currentTarget).get("email") ?? "",
    ).trim();
    const problem = !email
      ? copy.emailRequired
      : EMAIL_PATTERN.test(email)
        ? undefined
        : copy.emailInvalid;
    setFieldError(problem);
    if (problem) {
      setSummaryKey((n) => n + 1);
      return;
    }
    setPending(true);
    try {
      const response = await post("/api/v1/auth/password-reset", { email });
      if (!response.ok) setError(await messageFor(response, copy));
      else setSent(true);
    } catch {
      setError(copy.networkError);
    }
    setPending(false);
  }

  if (sent) {
    return (
      <Done title={copy.sentTitle}>
        <p>{copy.sent(validMinutes)}</p>
        <p>
          <TextLink href="/login" className="font-medium">
            {copy.backToSignIn}
          </TextLink>
        </p>
      </Done>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate method="post" className="space-y-5">
      <ErrorSummary
        title={ui.summaryTitle}
        errors={fieldError ? [{ id: "reset-email", message: fieldError }] : []}
        focusKey={summaryKey}
      />
      {error && <Alert>{error}</Alert>}
      <Input
        id="reset-email"
        name="email"
        type="email"
        label={copy.email}
        required
        autoComplete="username"
        inputMode="email"
        enterKeyHint="send"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        className="rtl:text-end"
        error={fieldError}
      />
      <Button type="submit" loading={pending} className="w-full">
        {pending ? copy.working : copy.sendLink}
      </Button>
    </form>
  );
}

function MissingLink({ copy }: { copy: AccountEmailCopy }) {
  return (
    <div className="space-y-3">
      <Alert>{copy.missingLink}</Alert>
      <p className="text-sm">
        <TextLink href="/forgot-password" className="font-medium">
          {copy.askAgain}
        </TextLink>
      </p>
    </div>
  );
}

export function ResetPasswordForm({ locale }: { locale: Locale }) {
  const copy = ACCOUNT_EMAIL_COPY[locale];
  const ui = FORM_COPY[locale];
  const token = useLinkToken();
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [summaryKey, setSummaryKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  if (token === null) return <MissingLink copy={copy} />;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !token) return;
    setError(null);
    const password = String(
      new FormData(event.currentTarget).get("password") ?? "",
    );
    const problem = !password
      ? copy.passwordRequired
      : password.length < PASSWORD_MIN_LENGTH
        ? copy.passwordTooShort
        : undefined;
    setFieldError(problem);
    if (problem) {
      setSummaryKey((n) => n + 1);
      return;
    }
    setPending(true);
    try {
      const response = await post("/api/v1/auth/password-reset/confirm", {
        token,
        password,
      });
      if (!response.ok) setError(await messageFor(response, copy));
      else setDone(true);
    } catch {
      setError(copy.networkError);
    }
    setPending(false);
  }

  if (done) {
    return (
      <Done title={copy.resetDoneTitle}>
        <p>{copy.resetDone}</p>
        <p>
          <TextLink href="/login" className="font-medium">
            {copy.signIn}
          </TextLink>
        </p>
      </Done>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate method="post" className="space-y-5">
      <ErrorSummary
        title={ui.summaryTitle}
        errors={
          fieldError ? [{ id: "reset-password", message: fieldError }] : []
        }
        focusKey={summaryKey}
      />
      {error && (
        <div className="space-y-2">
          <Alert>{error}</Alert>
          {error === copy.linkInvalid && (
            <p className="text-sm">
              <TextLink href="/forgot-password" className="font-medium">
                {copy.askAgain}
              </TextLink>
            </p>
          )}
        </div>
      )}
      <PasswordInput
        id="reset-password"
        name="password"
        locale={locale}
        label={copy.newPassword}
        required
        autoComplete="new-password"
        enterKeyHint="go"
        minLength={PASSWORD_MIN_LENGTH}
        hint={copy.passwordHint}
        error={fieldError}
      />
      <Button
        type="submit"
        loading={pending || token === undefined}
        className="w-full"
      >
        {pending ? copy.working : copy.savePassword}
      </Button>
    </form>
  );
}

export function VerifyEmailForm({ locale }: { locale: Locale }) {
  const copy = ACCOUNT_EMAIL_COPY[locale];
  const token = useLinkToken();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  if (token === null) return <MissingLink copy={copy} />;

  if (done) {
    return (
      <Done title={copy.verifiedTitle}>
        <p>{copy.verified}</p>
        <p>
          <TextLink href="/dashboard" className="font-medium">
            {copy.toDashboard}
          </TextLink>
        </p>
      </Done>
    );
  }

  // A button, not an automatic request on load: mail scanners open links,
  // and must not be the ones confirming the address.
  async function onConfirm() {
    if (pending || !token) return;
    setError(null);
    setPending(true);
    try {
      const response = await post("/api/v1/auth/email-verification/confirm", {
        token,
      });
      if (!response.ok) setError(await messageFor(response, copy));
      else setDone(true);
    } catch {
      setError(copy.networkError);
    }
    setPending(false);
  }

  return (
    <div className="space-y-5">
      {error && <Alert>{error}</Alert>}
      <Button
        type="button"
        onClick={onConfirm}
        loading={pending || token === undefined}
        className="w-full"
      >
        {pending ? copy.working : copy.confirm}
      </Button>
    </div>
  );
}

/**
 * A quiet note on the dashboard while the account's address is unconfirmed,
 * with a way to have the email sent again.
 */
export function VerifyEmailNotice({ locale }: { locale: Locale }) {
  const copy = ACCOUNT_EMAIL_COPY[locale];
  const [state, setState] = useState<"idle" | "pending" | "sent" | string>(
    "idle",
  );

  async function onResend() {
    if (state === "pending") return;
    setState("pending");
    try {
      const response = await post("/api/v1/auth/email-verification");
      setState(response.ok ? "sent" : await messageFor(response, copy));
    } catch {
      setState(copy.networkError);
    }
  }

  const failure =
    state !== "idle" && state !== "pending" && state !== "sent" ? state : null;

  return (
    <section
      aria-labelledby="verify-email-notice"
      className="border-line-strong bg-surface-sunken rounded-card border p-4 sm:p-5"
    >
      <h2 id="verify-email-notice" className="text-ink font-medium">
        {copy.noticeTitle}
      </h2>
      <p className="text-ink-muted mt-1 text-sm leading-relaxed">
        {copy.notice}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {state !== "sent" && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onResend}
            loading={state === "pending"}
          >
            {copy.resend}
          </Button>
        )}
        <p role="status" className="text-ink-muted text-sm">
          {state === "sent" ? copy.resent : ""}
        </p>
      </div>
      {failure && (
        <div className="mt-3">
          <Alert>{failure}</Alert>
        </div>
      )}
    </section>
  );
}
