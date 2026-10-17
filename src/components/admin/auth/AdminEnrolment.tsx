"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { CHOICE_ROW_CLASS } from "@/components/ui/field";
import type { Locale } from "@/lib/locale";

import { ADMIN_AUTH_COPY } from "./admin-auth-copy";
import { postJson } from "./post-json";

interface Started {
  secret: string;
  otpauthUri: string;
}

/** The key in groups of four, which is how an authenticator app shows it. */
const grouped = (secret: string) =>
  secret.match(/.{1,4}/g)?.join(" ") ?? secret;

/**
 * First-time setup of the authenticator, then the recovery codes (shown once).
 * It issues no session: when the person confirms they saved the codes,
 * `onDone` sends them back to the password step.
 *
 * Used by the sign-in (an administrator with no authenticator) and by the
 * bootstrap (the first administrator), with the challenge each of them made.
 */
export function AdminEnrolment({
  challengeToken,
  locale,
  onDone,
  onExpired,
}: {
  challengeToken: string;
  locale: Locale;
  onDone: () => void;
  /** The challenge is gone (expired or used up): start again from the password. */
  onExpired: () => void;
}) {
  const copy = ADMIN_AUTH_COPY[locale];
  const [started, setStarted] = useState<Started | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const asked = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  function messageFor(result: {
    code: string;
    reason: string | null;
    network: boolean;
  }) {
    if (result.network) return copy.networkError;
    return (
      (result.reason && copy.errors[result.reason]) ||
      copy.errors[result.code] ||
      copy.genericError
    );
  }

  // Ask for the key once. The server returns the same key if it is asked again
  // (a reload, a second tab), so this is safe to repeat.
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void postJson<Started>("/api/v1/admin-auth/enrol/start", {
      challengeToken,
    }).then((result) => {
      if (result.ok) return setStarted(result.data);
      if (result.reason === "challenge_expired") return onExpired();
      setError(messageFor(result));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeToken]);

  useEffect(() => {
    if (recovery) headingRef.current?.focus();
  }, [recovery]);

  async function onConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    setError(null);
    if (code.trim() === "") return setCodeError(copy.codeRequired);
    setCodeError(undefined);
    setPending(true);
    const result = await postJson<{ recoveryCodes: string[] }>(
      "/api/v1/admin-auth/enrol/complete",
      { challengeToken, code },
    );
    setPending(false);
    if (result.ok) return setRecovery(result.data.recoveryCodes);
    if (result.reason === "challenge_expired") return onExpired();
    setError(messageFor(result));
  }

  async function copyAll() {
    try {
      await navigator.clipboard.writeText((recovery ?? []).join("\n"));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const errorBox = error && (
    <p
      role="alert"
      className="border-danger bg-danger-subtle text-ink rounded-control flex items-start gap-2 border px-3 py-2.5 text-sm"
    >
      <Icon
        name="alert-triangle"
        size={18}
        className="text-danger mt-0.5 shrink-0"
      />
      <span>{error}</span>
    </p>
  );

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
        <p className="text-ink-muted text-base leading-relaxed">
          {copy.recoveryLead}
        </p>
        <p className="border-warning bg-warning-subtle text-ink rounded-control border px-3 py-2.5 text-sm">
          {copy.recoveryWarn}
        </p>
        <ul
          aria-label={copy.recoveryList}
          dir="ltr"
          className="bg-surface-sunken rounded-control grid grid-cols-1 gap-2 p-4 font-mono text-base sm:grid-cols-2"
        >
          {recovery.map((code) => (
            <li key={code} className="text-ink break-all">
              {code}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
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
        <p role="status" className="text-ink-muted min-h-5 text-sm">
          {copied ? copy.copied : ""}
        </p>
        <label className={CHOICE_ROW_CLASS}>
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
          className="w-full"
          disabled={!saved}
          onClick={onDone}
        >
          {copy.goToSignIn}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onConfirm} noValidate className="space-y-5">
      <h2 className="text-h3 text-ink font-semibold">{copy.enrolTitle}</h2>
      <p className="text-ink-muted text-base leading-relaxed">
        {copy.enrolLead}
      </p>
      {errorBox}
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
              className="bg-surface-sunken text-ink rounded-control px-3 py-3 font-mono text-lg tracking-wide break-all select-all"
            >
              {grouped(started.secret)}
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

      <Input
        id="admin-enrol-code"
        name="code"
        label={copy.enrolCodeLabel}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        className="rtl:text-end"
        error={codeError}
      />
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
