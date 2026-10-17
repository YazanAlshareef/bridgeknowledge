"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import type { Locale } from "@/lib/locale";

import { ADMIN_AUTH_COPY } from "./admin-auth-copy";
import { AdminEnrolment } from "./AdminEnrolment";
import { postJson } from "./post-json";

/**
 * Create the first administrator from an account already registered on the
 * site (D-0052). On success the person goes straight into enrolment; the
 * account is an administrator in name only until it has an authenticator and
 * has signed in at /admin/login.
 */
export function AdminBootstrapForm({ locale }: { locale: Locale }) {
  const copy = ADMIN_AUTH_COPY[locale];
  const router = useRouter();
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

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
    const first = ["email", "password", "token"].find((f) => problems[f]);
    if (first) {
      document.getElementById(`admin-bootstrap-${first}`)?.focus();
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
  }

  if (challengeToken) {
    return (
      <div className="space-y-5">
        <p
          role="status"
          className="border-line bg-surface-sunken text-ink rounded-control border px-3 py-2.5 text-sm"
        >
          {copy.bootstrapNext}
        </p>
        <AdminEnrolment
          challengeToken={challengeToken}
          locale={locale}
          onDone={() => {
            router.push("/admin/login");
          }}
          onExpired={() => {
            router.push("/admin/login");
          }}
        />
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {error && (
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
      )}
      <Input
        id="admin-bootstrap-email"
        name="email"
        type="email"
        label={copy.bootstrapEmail}
        required
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        className="rtl:text-end"
        error={fieldErrors.email}
      />
      <Input
        id="admin-bootstrap-password"
        name="password"
        type="password"
        label={copy.bootstrapPassword}
        required
        autoComplete="current-password"
        error={fieldErrors.password}
      />
      <Input
        id="admin-bootstrap-token"
        name="token"
        type="password"
        label={copy.bootstrapToken}
        hint={copy.bootstrapTokenHint}
        required
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        className="rtl:text-end"
        error={fieldErrors.token}
      />
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        {pending ? copy.working : copy.bootstrapSubmit}
      </Button>
    </form>
  );
}
