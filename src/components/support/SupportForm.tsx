"use client";

import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { ErrorSummary } from "@/components/ui/error-summary";
import { FORM_COPY } from "@/components/ui/form-copy";
import { FormNote } from "@/components/ui/form-note";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import type { SupportAnswer } from "@/server/services/support-agent.service";

import { SUPPORT_COPY } from "./support-copy";
import { SupportAnswerView } from "./SupportAnswerView";

export function SupportForm({
  applications,
  locale,
}: {
  applications: { id: string; label: string }[];
  locale: Locale;
}) {
  const copy = SUPPORT_COPY[locale];
  const [pending, setPending] = useState(false);
  const [tooShort, setTooShort] = useState(false);
  // Raised on every refused submit, so the summary takes focus each time.
  const [summaryKey, setSummaryKey] = useState(0);
  const ui = FORM_COPY[locale];
  const [failure, setFailure] = useState<"rate" | "generic" | null>(null);
  const [result, setResult] = useState<{
    answer: SupportAnswer;
    question: string;
    applicationId?: string;
  } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // The language switch refreshes in place, so this state survives it. The
  // answer was written in the old language: drop it and keep the question box.
  const [shownLocale, setShownLocale] = useState(locale);
  if (shownLocale !== locale) {
    setShownLocale(locale);
    setTooShort(false);
    setFailure(null);
    setResult(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = Object.fromEntries(
      new FormData(event.currentTarget),
    ) as Record<string, string>;
    const question = (data.question ?? "").trim();
    setTooShort(question.length < 3);
    if (question.length < 3) {
      setSummaryKey((n) => n + 1);
      return;
    }
    const applicationId = data.application || undefined;
    setPending(true);
    setFailure(null);
    try {
      const response = await fetch("/api/v1/support/answer", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, applicationId, locale }),
      });
      if (!response.ok) {
        setResult(null);
        setFailure(response.status === 429 ? "rate" : "generic");
        return;
      }
      const body = (await response.json()) as { data: SupportAnswer };
      setResult({ answer: body.data, question, applicationId });
      setTimeout(() => ref.current?.focus(), 0);
    } catch {
      setResult(null);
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
              ? [{ id: "support-question", message: copy.form.tooShort }]
              : []
          }
          focusKey={summaryKey}
        />
        <FormNote locale={locale} />
        <Textarea
          id="support-question"
          label={copy.form.question}
          hint={copy.form.questionHint}
          name="question"
          required
          rows={4}
          maxLength={1000}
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
      <div ref={ref} tabIndex={-1} className="outline-none" aria-live="polite">
        {failure && (
          <ErrorState
            className="mt-8"
            locale={locale}
            title={copy.answer.errors[failure]}
          />
        )}
        {result && (
          <SupportAnswerView
            answer={result.answer}
            question={result.question}
            applicationId={result.applicationId}
            locale={locale}
          />
        )}
      </div>
    </>
  );
}
