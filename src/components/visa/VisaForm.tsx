"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { ErrorSummary } from "@/components/ui/error-summary";
import { FORM_COPY } from "@/components/ui/form-copy";
import { FormNote } from "@/components/ui/form-note";
import { Heading } from "@/components/ui/heading";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
// JSON turns dates into strings, so `verifiedAt` is wrapped in `new Date` below.
import type { VisaAnswer } from "@/server/services/visa-guidance.service";

import { VISA_COPY } from "./visa-copy";
import { localizedHref } from "@/lib/locale-path";

/**
 * Ask a visa question and read the answer. The notice is shown with every
 * answer, including "no source", because it is the server's statement of what
 * this service is.
 */
export function VisaForm({ locale }: { locale: Locale }) {
  const copy = VISA_COPY[locale];
  const to = (path: string) => localizedHref(path, locale);
  const a = copy.answer;
  const [pending, setPending] = useState(false);
  const [tooShort, setTooShort] = useState(false);
  // Raised on every refused submit, so the summary takes focus each time.
  const [summaryKey, setSummaryKey] = useState(0);
  const ui = FORM_COPY[locale];
  const [failure, setFailure] = useState<"rate" | "generic" | null>(null);
  const [answer, setAnswer] = useState<VisaAnswer | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  // The language switch refreshes in place, so this state survives it. The
  // answer was written in the old language: drop it and keep the question box.
  const [shownLocale, setShownLocale] = useState(locale);
  if (shownLocale !== locale) {
    setShownLocale(locale);
    setTooShort(false);
    setFailure(null);
    setAnswer(null);
  }

  const date = new Intl.DateTimeFormat(
    locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB",
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
  );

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
    setPending(true);
    setFailure(null);
    try {
      const response = await fetch("/api/v1/visa/answer", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, locale }),
      });
      if (!response.ok) {
        setAnswer(null);
        setFailure(response.status === 429 ? "rate" : "generic");
        return;
      }
      const body = (await response.json()) as { data: VisaAnswer };
      setAnswer(body.data);
      setTimeout(() => ref.current?.focus(), 0);
    } catch {
      setAnswer(null);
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
              ? [{ id: "visa-question", message: copy.form.tooShort }]
              : []
          }
          focusKey={summaryKey}
        />
        <FormNote locale={locale} />
        <Textarea
          id="visa-question"
          label={copy.form.question}
          hint={copy.form.questionHint}
          name="question"
          required
          dir="auto"
          rows={4}
          maxLength={1000}
          error={tooShort ? copy.form.tooShort : undefined}
        />
        <div>
          <Button type="submit" loading={pending}>
            {pending ? copy.form.submitting : copy.form.submit}
          </Button>
        </div>
      </form>
      <div ref={ref} tabIndex={-1} className="outline-none">
        {failure && (
          <ErrorState
            className="mt-8"
            locale={locale}
            title={a.errors[failure]}
          />
        )}
        {answer && (
          <section
            aria-labelledby="visa-answer-title"
            data-outcome={answer.outcome}
            className="mt-10"
          >
            <Heading level={2} size="h2" id="visa-answer-title">
              {a.heading}
            </Heading>
            {answer.outcome === "unavailable" && (
              <p className="mt-4 text-sm">
                {a.unavailable[answer.unavailableReason ?? "not_implemented"]}
              </p>
            )}
            {answer.outcome === "no_source" && (
              <p className="mt-4 max-w-3xl text-sm">{a.noSource}</p>
            )}
            {answer.outcome === "needs_person" && (
              <>
                <p className="mt-4 max-w-3xl text-sm">{a.needsPerson}</p>
                <p className="mt-3 text-sm">
                  <Link
                    href={to("/support")}
                    className="text-accent inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {a.supportLink}
                  </Link>
                </p>
              </>
            )}
            {answer.articles.length > 0 && (
              <ul className="mt-4 space-y-4">
                {answer.articles.map((article) => (
                  <Card as="li" key={article.key} className="p-5">
                    <Heading level={3} size="h3">
                      <bdi>{article.title}</bdi>
                    </Heading>
                    <p className="mt-2 text-sm break-words">
                      <bdi>{article.excerpt}</bdi>
                    </p>
                    <p className="text-ink-muted mt-3 text-xs">
                      {a.verified(date.format(new Date(article.verifiedAt)))} ·{" "}
                      {a.source}:{" "}
                      <a
                        href={article.sourceUrl ?? undefined}
                        rel="noopener noreferrer"
                        target="_blank"
                        className="text-accent underline underline-offset-4"
                      >
                        <bdi dir="ltr">{article.sourceUrl}</bdi>
                      </a>
                    </p>
                  </Card>
                ))}
              </ul>
            )}
            <p className="text-ink-muted mt-8 max-w-3xl text-sm" data-notice>
              {answer.notice}
            </p>
          </section>
        )}
      </div>
    </>
  );
}
