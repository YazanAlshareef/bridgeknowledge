"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { PUBLIC_REGISTRATION_ROLES } from "@/server/domain/enums";

export interface ClaimableSchool {
  id: string;
  name: string;
  city: string;
  country: string;
}

export interface AuthFormProps {
  mode: "register" | "login";
  /** Where to go after success. Defaults to the dashboard. */
  redirectTo?: string;
  /**
   * Published schools a "school" registrant can claim. Only used in
   * register mode — login never renders the picker.
   */
  schools?: ClaimableSchool[];
}

const ROLE_LABELS: Record<(typeof PUBLIC_REGISTRATION_ROLES)[number], string> =
  {
    student: "I am the student",
    parent: "I am a parent or guardian",
    agent: "I am a counsellor or agency",
    school: "I represent a school",
  };

const FIELD =
  "border-border-subtle bg-surface text-ink placeholder-ink-muted focus:border-primary rounded-token w-full border px-3 py-2 text-base focus:outline-none";
const LABEL = "text-ink mb-1 block text-sm font-medium";

/**
 * Sign-up and sign-in, sharing one component because they share one shape.
 *
 * The server sets an httpOnly session cookie; nothing here ever sees a token,
 * which is what stops an XSS bug from walking off with a session. On success
 * this calls `router.refresh()` so server components re-render as the newly
 * signed-in actor rather than from a cache that still says anonymous.
 */
export function AuthForm({
  mode,
  redirectTo = "/dashboard",
  schools = [],
}: AuthFormProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [role, setRole] =
    useState<(typeof PUBLIC_REGISTRATION_ROLES)[number]>("student");

  const isRegister = mode === "register";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(event.currentTarget);
    const body = isRegister
      ? {
          email: String(form.get("email") ?? ""),
          password: String(form.get("password") ?? ""),
          role: String(form.get("role") ?? "student"),
          firstName: String(form.get("firstName") ?? ""),
          lastName: String(form.get("lastName") ?? ""),
          ...(role === "school"
            ? { schoolId: String(form.get("schoolId") ?? "") }
            : {}),
        }
      : {
          email: String(form.get("email") ?? ""),
          password: String(form.get("password") ?? ""),
        };

    try {
      const response = await fetch(
        isRegister ? "/api/v1/auth/register" : "/api/v1/auth/login",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(
          payload?.error?.message ?? "Something went wrong. Please try again.",
        );
        setPending(false);
        return;
      }

      // `redirectTo` is fixed at page load from `?next=`, before the visitor
      // has picked a role — so an unrequested default sends a school
      // registrant to the school dashboard rather than the student one. An
      // explicit `next` (a real return-to destination) is always honoured.
      const destination =
        isRegister && role === "school" && redirectTo === "/dashboard"
          ? "/school"
          : redirectTo;
      router.push(destination);
      // Server components cache per-route; without this the header and
      // dashboard would render as the anonymous actor we no longer are.
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <p
          role="alert"
          className="rounded-token border-danger/30 bg-danger/10 text-danger border px-3 py-2 text-sm"
        >
          {error}
        </p>
      )}

      {isRegister && (
        <>
          <fieldset>
            <legend className={LABEL}>Who is signing up?</legend>
            <div className="space-y-2">
              {PUBLIC_REGISTRATION_ROLES.map((option, index) => (
                <label
                  key={option}
                  className="border-border-subtle rounded-token flex cursor-pointer items-center gap-3 border px-3 py-2 text-sm"
                >
                  <input
                    type="radio"
                    name="role"
                    value={option}
                    defaultChecked={index === 0}
                    onChange={() => setRole(option)}
                    className="accent-primary"
                  />
                  <span className="text-ink">{ROLE_LABELS[option]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {role === "school" && (
            <div>
              <label htmlFor="auth-school-id" className={LABEL}>
                Which school are you representing?
              </label>
              <select
                id="auth-school-id"
                name="schoolId"
                required
                defaultValue=""
                className={FIELD}
              >
                <option value="" disabled>
                  Select a school
                </option>
                {schools.map((school) => (
                  <option key={school.id} value={school.id}>
                    {school.name} — {school.city}, {school.country}
                  </option>
                ))}
              </select>
              <p className="text-ink-muted mt-1 text-sm">
                Any Bridge Knowledge account can currently claim a listed
                school. A second colleague at the same school can register and
                join it too.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="auth-first-name" className={LABEL}>
                First name
              </label>
              <input
                id="auth-first-name"
                name="firstName"
                required
                maxLength={100}
                autoComplete="given-name"
                className={FIELD}
              />
            </div>
            <div>
              <label htmlFor="auth-last-name" className={LABEL}>
                Last name
              </label>
              <input
                id="auth-last-name"
                name="lastName"
                required
                maxLength={100}
                autoComplete="family-name"
                className={FIELD}
              />
            </div>
          </div>
        </>
      )}

      <div>
        <label htmlFor="auth-email" className={LABEL}>
          Email
        </label>
        <input
          id="auth-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className={FIELD}
        />
      </div>

      <div>
        <label htmlFor="auth-password" className={LABEL}>
          Password
        </label>
        <input
          id="auth-password"
          name="password"
          type="password"
          required
          // `new-password` on sign-up tells a password manager to offer to
          // generate one; `current-password` on sign-in tells it to fill.
          autoComplete={isRegister ? "new-password" : "current-password"}
          minLength={isRegister ? 10 : undefined}
          className={FIELD}
          aria-describedby={isRegister ? "auth-password-hint" : undefined}
        />
        {isRegister && (
          <p id="auth-password-hint" className="text-ink-muted mt-1 text-sm">
            At least 10 characters. A few ordinary words you will remember beats
            a short one with symbols in it.
          </p>
        )}
      </div>

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Working…" : isRegister ? "Create account" : "Sign in"}
      </Button>
    </form>
  );
}
