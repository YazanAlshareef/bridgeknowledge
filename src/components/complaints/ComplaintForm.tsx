"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { ErrorSummary } from "@/components/ui/error-summary";
import { FORM_COPY } from "@/components/ui/form-copy";
import { FormNote } from "@/components/ui/form-note";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";

import { COMPLAINTS_COPY } from "./complaints-copy";

/** File a complaint. The server checks the application is the person's own. */
export function ComplaintForm({
  applications,
  locale,
}: {
  applications: { id: string; label: string }[];
  locale: Locale;
}) {
  const copy = COMPLAINTS_COPY[locale];
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [tooShort, setTooShort] = useState(false);
  // Raised on every refused submit, so the summary takes focus each time.
  const [summaryKey, setSummaryKey] = useState(0);
  const ui = FORM_COPY[locale];
  const [failure, setFailure] = useState<"rate" | "generic" | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const status = useRef<HTMLDivElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    const message = (data.message ?? "").trim();
    setTooShort(message.length < 10);
    if (message.length < 10) {
      setSummaryKey((n) => n + 1);
      return;
    }
    setPending(true);
    setFailure(null);
    setSent(null);
    try {
      const response = await fetch("/api/v1/complaints", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message,
          applicationId: data.application || undefined,
          locale,
        }),
      });
      if (!response.ok) {
        setFailure(response.status === 429 ? "rate" : "generic");
        return;
      }
      const body = (await response.json()) as { data: { reference: string } };
      setSent(body.data.reference);
      form.reset();
      router.refresh();
      setTimeout(() => status.current?.focus(), 0);
    } catch {
      setFailure("generic");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <form
        onSubmit={submit}
        noValidate
        className="border-line bg-surface rounded-card mt-8 grid gap-5 border p-5"
      >
        <ErrorSummary
          title={ui.summaryTitle}
          errors={
            tooShort
              ? [{ id: "complaint-message", message: copy.form.tooShort }]
              : []
          }
          focusKey={summaryKey}
        />
        <FormNote locale={locale} />
        <Textarea
          id="complaint-message"
          label={copy.form.message}
          hint={copy.form.messageHint}
          name="message"
          required
          rows={6}
          maxLength={2000}
          error={tooShort ? copy.form.tooShort : undefined}
        />
        {applications.length > 0 && (
          <Select
            label={copy.form.application}
            optional={ui.optional}
            name="application"
            defaultValue=""
          >
            <option value="">{copy.form.none}</option>
            {applications.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </Select>
        )}
        <div>
          <Button type="submit" loading={pending}>
            {pending ? copy.form.submitting : copy.form.submit}
          </Button>
        </div>
      </form>
      <div
        ref={status}
        tabIndex={-1}
        className="outline-none"
        aria-live="polite"
      >
        {failure && (
          <ErrorState
            className="mt-8"
            locale={locale}
            title={copy.errors[failure]}
          />
        )}
        {sent && (
          <p className="border-line bg-surface-sunken rounded-card mt-8 border p-4 text-sm">
            {copy.sent}{" "}
            <span className="font-mono">
              <bdi dir="ltr">{sent}</bdi>
            </span>
            . {copy.sentNote}
          </p>
        )}
      </div>
    </>
  );
}
