"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { ErrorSummary } from "@/components/ui/error-summary";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { CHOICE_ROW_CLASS, LABEL_CLASS } from "@/components/ui/field";
import { FORM_COPY } from "@/components/ui/form-copy";
import { FormNote } from "@/components/ui/form-note";
import { PasswordInput } from "@/components/ui/password-input";
import { TextLink } from "@/components/ui/text-link";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";
import { PUBLIC_REGISTRATION_ROLES } from "@/server/domain/enums";

import { PUBLIC_SIGN_IN_REFUSALS } from "@/components/admin/auth/admin-auth-copy";

import { AUTH_COPY } from "./auth-copy";

/** The trap input's DOM name: neutral, so no heuristic reads it as a field to fill. */
const TRAP_FIELD = "bk_c9";
import {
  AUTH_FIELD_ORDER,
  PASSWORD_MIN_LENGTH,
  validateAuth,
  type AuthErrors,
  type AuthField,
} from "./auth-validation";
import { SCHOOL_SEARCH_ID, SchoolPicker } from "./SchoolPicker";

export interface AuthFormProps {
  mode: "register" | "login";
  /** Where to go after success. Defaults to the dashboard. */
  redirectTo?: string;
  locale?: Locale;
  /**
   * Whether to point administrators at /admin/login. Off when the admin area
   * has its own address (D-0075): the public site does not advertise it.
   */
  showAdminLink?: boolean;
}

/** The id of each field's control, so a message can send focus to it. */
const FIELD_ID: Record<AuthField, string> = {
  schoolId: SCHOOL_SEARCH_ID,
  firstName: "auth-first-name",
  lastName: "auth-last-name",
  email: "auth-email",
  password: "auth-password",
  terms: "auth-terms",
};

/**
 * Sign-up and sign-in, sharing one component because they share one shape.
 *
 * The server sets an httpOnly session cookie; nothing here ever sees a token,
 * which is what stops an XSS bug from walking off with a session. On success
 * this calls `router.refresh()` so server components re-render as the newly
 * signed-in actor rather than from a cache that still says anonymous.
 *
 * Mistakes are reported beside the field they belong to (`aria-invalid` and a
 * message the control is described by) and together in an error summary that
 * takes focus, with a link to each field (D-0058). The
 * browser's own validation bubbles are off (`noValidate`) because they are in
 * the browser's language, not the page's. The server validates again and has
 * the last word: an error it sends that is not about one field (a wrong
 * password, a rate limit) shows in the `role="alert"` panel above the button,
 * and a duplicate email is also marked on the email field.
 */
export function AuthForm({
  mode,
  redirectTo = "/dashboard",
  locale = "en",
  showAdminLink = true,
}: AuthFormProps) {
  const copy = AUTH_COPY[locale];
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  // A correct password that is not welcome HERE (an administrator, a paused
  // agency): said plainly, with where to go, instead of "incorrect".
  const [refusal, setRefusal] = useState<{
    text: string;
    href: string;
    linkText: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<AuthErrors>({});
  // Raised on every refused submit, so the summary takes focus each time.
  const [summaryKey, setSummaryKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [role, setRole] =
    useState<(typeof PUBLIC_REGISTRATION_ROLES)[number]>("student");
  const rolesLegendId = useId();

  const isRegister = mode === "register";

  // When the form appeared, for the trap's time check (src/server/domain/bot-trap.ts).
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = performance.now();
  }, []);
  const ui = FORM_COPY[locale];
  const summary = AUTH_FIELD_ORDER.filter((field) => fieldErrors[field]).map(
    (field) => ({ id: FIELD_ID[field], message: fieldErrors[field] as string }),
  );

  function fail(errors: AuthErrors) {
    setFieldErrors(errors);
    setSummaryKey((n) => n + 1);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setRefusal(null);

    const form = new FormData(event.currentTarget);
    const values = {
      firstName: String(form.get("firstName") ?? ""),
      lastName: String(form.get("lastName") ?? ""),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      role: String(form.get("role") ?? "student"),
      schoolId: String(form.get("schoolId") ?? ""),
      bkTrap: String(form.get(TRAP_FIELD) ?? ""),
      acceptTerms: form.get("acceptTerms") === "on",
    };

    const problems = validateAuth(mode, values, copy);
    if (Object.keys(problems).length > 0) {
      fail(problems);
      return;
    }
    setFieldErrors({});
    setPending(true);

    const body = isRegister
      ? {
          email: values.email,
          password: values.password,
          role: values.role,
          firstName: values.firstName,
          lastName: values.lastName,
          ...(role === "school" ? { schoolId: values.schoolId } : {}),
          acceptTerms: true,
          // Empty for a person; see the honeypot field below.
          ...(values.bkTrap !== ""
            ? {
                bkTrap: values.bkTrap,
                bkElapsedMs: Math.round(performance.now() - openedAt.current),
              }
            : {}),
        }
      : { email: values.email, password: values.password };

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
        const refused =
          PUBLIC_SIGN_IN_REFUSALS[locale][
            payload?.error?.details
              ?.reason as keyof (typeof PUBLIC_SIGN_IN_REFUSALS)["en"]
          ];
        if (!isRegister && refused) {
          setRefusal(refused);
          setPending(false);
          return;
        }
        // A duplicate email is about one field: it is said there and in the
        // summary, not a third time in the alert.
        if (isRegister && payload?.error?.code === "conflict") {
          fail({ email: copy.emailTaken });
          setPending(false);
          return;
        }
        // The server's messages are English. The common ones are translated
        // by code; anything else falls back to the server's own wording.
        setError(
          payload?.error?.details?.reason === "bot_check"
            ? copy.botCheck
            : (copy.errorByCode[payload?.error?.code] ??
                payload?.error?.message ??
                copy.genericError),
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
      setError(copy.networkError);
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      // Never a GET: before a script has run (or with none) a plain submit would
      // put the password in the address. A post keeps it out of the URL.
      method="post"
      className="space-y-5"
    >
      <ErrorSummary
        title={ui.summaryTitle}
        errors={summary}
        focusKey={summaryKey}
      />

      <FormNote locale={locale} />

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

      {refusal && (
        <div
          role="alert"
          className="border-line-strong bg-surface-sunken text-ink rounded-control border px-3 py-2.5 text-sm"
        >
          <p>{refusal.text}</p>
          <p className="mt-2">
            <TextLink href={refusal.href} className="font-medium">
              {refusal.linkText}
            </TextLink>
          </p>
        </div>
      )}

      {isRegister && (
        // Spam trap: off-screen, out of the tab order and hidden from screen
        // readers, so only a script that fills every field puts anything in it.
        <div
          aria-hidden="true"
          className="pointer-events-none fixed -start-[9999px] top-0 h-px w-px overflow-hidden"
        >
          <input
            type="text"
            name={TRAP_FIELD}
            tabIndex={-1}
            autoComplete="off"
            enterKeyHint="next"
            data-lpignore="true"
            data-1p-ignore="true"
            data-bwignore="true"
            data-form-type="other"
            defaultValue=""
          />
        </div>
      )}

      {isRegister && (
        <>
          <fieldset>
            <legend id={rolesLegendId} className={LABEL_CLASS}>
              {copy.whoIsSigningUp}
            </legend>
            {/* Two columns suit an even number of cards; with three (agency
                sign-up is paused) the third would stand alone, so one column. */}
            <div
              className={
                PUBLIC_REGISTRATION_ROLES.length % 2 === 0
                  ? "grid gap-2 sm:grid-cols-2"
                  : "grid gap-2"
              }
            >
              {PUBLIC_REGISTRATION_ROLES.map((option, index) => (
                <RoleCard
                  key={option}
                  value={option}
                  defaultChecked={index === 0}
                  onSelect={() => setRole(option)}
                >
                  {copy.roles[option]}
                </RoleCard>
              ))}
            </div>
          </fieldset>

          {role === "school" && (
            <div>
              <SchoolPicker locale={locale} error={fieldErrors.schoolId} />
              <p className="text-ink-muted mt-3 text-sm">{copy.claimNote}</p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Input
              id={FIELD_ID.firstName}
              name="firstName"
              label={copy.firstName}
              required
              maxLength={100}
              autoComplete="given-name"
              enterKeyHint="next"
              dir="auto"
              error={fieldErrors.firstName}
            />
            <Input
              id={FIELD_ID.lastName}
              name="lastName"
              label={copy.lastName}
              required
              maxLength={100}
              autoComplete="family-name"
              enterKeyHint="next"
              dir="auto"
              error={fieldErrors.lastName}
            />
          </div>
        </>
      )}

      <Input
        id={FIELD_ID.email}
        name="email"
        type="email"
        label={copy.email}
        required
        // `username` on sign-in lets a password manager pair it with the
        // password; `email` on sign-up is what the field is.
        autoComplete={isRegister ? "email" : "username"}
        inputMode="email"
        enterKeyHint="next"
        autoCapitalize="none"
        spellCheck={false}
        // An address is left to right whatever the page's language: in a
        // right-to-left field a long one was clipped at its start and its
        // punctuation was reordered as it was typed. Right-aligned in Arabic.
        dir="ltr"
        className="rtl:text-end"
        error={fieldErrors.email}
      />

      <PasswordInput
        id={FIELD_ID.password}
        name="password"
        locale={locale}
        label={copy.password}
        required
        // `new-password` on sign-up tells a password manager to offer to
        // generate one; `current-password` on sign-in tells it to fill.
        autoComplete={isRegister ? "new-password" : "current-password"}
        // The field that submits the form on Enter.
        enterKeyHint="go"
        minLength={isRegister ? PASSWORD_MIN_LENGTH : undefined}
        hint={isRegister ? copy.passwordHint : undefined}
        error={fieldErrors.password}
      />

      {!isRegister && (
        <p className="-mt-2 text-sm">
          <TextLink
            href="/forgot-password"
            className="inline-flex min-h-6 items-center pointer-coarse:min-h-11"
          >
            {copy.forgotPassword}
          </TextLink>
        </p>
      )}

      {isRegister && (
        <div>
          <label className={CHOICE_ROW_CLASS}>
            <input
              id={FIELD_ID.terms}
              type="checkbox"
              name="acceptTerms"
              required
              className="accent-accent size-5 shrink-0"
              aria-invalid={fieldErrors.terms ? true : undefined}
              aria-describedby={`${FIELD_ID.terms}-note${fieldErrors.terms ? ` ${FIELD_ID.terms}-error` : ""}`}
            />
            <span>
              {copy.agreeBefore}
              <TextLink href="/terms" external locale={locale}>
                {copy.termsLink}
              </TextLink>
              {/* The conjunction stays with the link that follows it: the link is
                  an inline-flex box, which the line may otherwise break before
                  (in Arabic the "و" was left stranded at the end of a line). */}
              <span className="whitespace-nowrap">
                {copy.agreeBetween}
                <TextLink href="/privacy" external locale={locale}>
                  {copy.privacyLink}
                </TextLink>
                {copy.agreeAfter}
              </span>
            </span>
          </label>
          {fieldErrors.terms && (
            <p
              id={`${FIELD_ID.terms}-error`}
              className="text-danger mt-2 text-sm"
            >
              {fieldErrors.terms}
            </p>
          )}
          <p
            id={`${FIELD_ID.terms}-note`}
            className="text-ink-muted mt-2 text-sm"
          >
            {copy.childNote}
          </p>
        </div>
      )}

      <Button type="submit" loading={pending} className="w-full" size="lg">
        {pending ? copy.working : isRegister ? copy.createAccount : copy.signIn}
      </Button>

      {!isRegister && showAdminLink && (
        <p className="text-ink-muted text-sm">
          {copy.adminHint}{" "}
          <TextLink href="/admin/login" className="font-medium">
            {copy.adminLink}
          </TextLink>
        </p>
      )}
    </form>
  );
}

/**
 * One role as a card the whole of which is the radio's label: a 44px-plus
 * target, the native radio inside it (so keyboard, forms and assistive
 * technology work as for any radio group), and a cobalt border plus the
 * radio's own dot when chosen. Selection never rests on colour alone.
 */
function RoleCard({
  value,
  defaultChecked,
  onSelect,
  children,
}: {
  value: string;
  defaultChecked: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "border-control-border bg-surface rounded-control flex min-h-12 items-center gap-3 border px-3 py-2.5 text-base sm:text-sm",
        "has-checked:border-accent has-checked:bg-accent-subtle has-focus-visible:outline-focus has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
        "ease-standard transition-colors duration-120",
      )}
    >
      <input
        type="radio"
        name="role"
        value={value}
        required
        defaultChecked={defaultChecked}
        onChange={onSelect}
        className="accent-accent size-5 shrink-0 focus-visible:outline-none"
      />
      <span className="text-ink">{children}</span>
    </label>
  );
}
