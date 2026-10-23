import Link from "next/link";

import {
  APPLICATION_STATUS_LABEL,
  STAGE_LABEL,
} from "@/components/journey/journey-labels";
import { Card } from "@/components/ui/card";
import { Heading } from "@/components/ui/heading";
import { schoolTextLang, type Locale } from "@/lib/locale";
// JSON turns dates into strings, so `verifiedAt` is wrapped in `new Date` below.
import type { SupportAnswer } from "@/server/services/support-agent.service";

import { SendToTeam } from "./SendToTeam";
import { SUPPORT_COPY } from "./support-copy";
import { localizedHref } from "@/lib/locale-path";

/** What the support agent answered, in words, with where each statement came from. */
export function SupportAnswerView({
  answer,
  question,
  applicationId,
  locale,
}: {
  answer: SupportAnswer;
  question: string;
  applicationId?: string;
  locale: Locale;
}) {
  const copy = SUPPORT_COPY[locale];
  const to = (path: string) => localizedHref(path, locale);
  const a = copy.answer;
  const date = new Intl.DateTimeFormat(
    locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB",
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
  );
  const showTeam = answer.outcome === "needs_person";

  return (
    <section
      aria-labelledby="support-answer-title"
      data-outcome={answer.outcome}
      className="mt-10"
    >
      <Heading level={2} size="h2" id="support-answer-title">
        {a.heading}
      </Heading>

      {answer.outcome === "unavailable" && (
        <p className="mt-4 text-sm">
          {a.unavailable[answer.unavailableReason ?? "not_implemented"]}
        </p>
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
                {article.sourceUrl ? (
                  <a
                    href={article.sourceUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                    className="text-accent underline underline-offset-4"
                  >
                    <bdi dir="ltr">{article.sourceUrl}</bdi>
                  </a>
                ) : (
                  <bdi>{article.sourceNote}</bdi>
                )}
              </p>
            </Card>
          ))}
        </ul>
      )}

      {answer.application && (
        <Card className="mt-4 p-5">
          <Heading level={3} size="h3">
            {a.yourApplication}
          </Heading>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-muted">{a.reference}</dt>
              <dd className="font-mono text-xs">
                <bdi dir="ltr">{answer.application.reference}</bdi>
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.status}</dt>
              <dd>
                {
                  APPLICATION_STATUS_LABEL[locale].applicant[
                    answer.application.status
                  ]
                }
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.stage}</dt>
              <dd>{STAGE_LABEL[locale][answer.application.currentStage]}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.school}</dt>
              <dd>
                <bdi lang={schoolTextLang(locale)}>
                  {answer.application.schoolName}
                </bdi>
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">{a.course}</dt>
              <dd>
                <bdi lang={schoolTextLang(locale)}>
                  {answer.application.courseName}
                </bdi>
              </dd>
            </div>
          </dl>
        </Card>
      )}

      {answer.applicationNote === "sign_in_required" && (
        <p className="mt-4 text-sm">
          {a.signIn}{" "}
          <Link
            href={to(`/login?next=${to("/support")}`)}
            className="text-accent underline underline-offset-4"
          >
            {a.signInLink}
          </Link>
        </p>
      )}
      {answer.applicationNote === "not_found" && (
        <p className="mt-4 text-sm">{a.notFound}</p>
      )}

      {answer.outcome === "needs_person" && (
        <p className="mt-4 max-w-3xl text-sm">
          {answer.humanReview.length > 0 ? a.needsPerson : a.noAnswer}
        </p>
      )}

      {showTeam && (
        <div className="mt-4">
          <SendToTeam
            message={question}
            applicationId={applicationId}
            signedIn={answer.canSendToTeam}
            locale={locale}
          />
        </div>
      )}

      <p className="text-ink-muted mt-8 max-w-3xl text-xs">
        {a.notAnAuthority}
      </p>
    </section>
  );
}
