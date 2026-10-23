import Link from "next/link";

import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import { buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Heading } from "@/components/ui/heading";
import { formatMoney } from "@/lib/format-money";
import { schoolTextLang, type Locale } from "@/lib/locale";
import type {
  AdvisorResult,
  AdvisorSchool,
  Match,
} from "@/server/services/sales-advisor.service";

import { SendToTeam } from "@/components/support/SendToTeam";

import { ADVISOR_COPY, type AdvisorCopy } from "./advisor-copy";
import { localizedHref } from "@/lib/locale-path";

function matchText(match: Match, copy: AdvisorCopy, locale: Locale): string {
  const m = copy.match;
  switch (match.kind) {
    case "country":
      return m.country;
    case "course_type":
      return `${m.course_type}: ${courseTypeLabel(match.courseType, locale === "ar")}`;
    case "level":
      return match.minEntryLevel
        ? m.levelMin(match.minEntryLevel)
        : m.levelOpen;
    case "budget":
      return m.budget(
        formatMoney(match.lowestPriceMinor, match.currency, locale),
        formatMoney(match.budgetMinor, match.currency, locale),
        copy.units[match.unit] ?? match.unit,
      );
    case "duration":
      return m.duration(match.weeks);
  }
}

function SchoolCard({
  school,
  why,
  locale,
  copy,
}: {
  school: AdvisorSchool;
  why: string | undefined;
  locale: Locale;
  copy: AdvisorCopy;
}) {
  const to = (path: string) => localizedHref(path, locale);
  const isAr = locale === "ar";
  const city = isAr ? (school.cityAr ?? school.cityEn) : school.cityEn;
  const country = isAr
    ? (school.countryAr ?? school.countryEn)
    : school.countryEn;
  const r = copy.results;
  return (
    <Card as="li" className="flex flex-col justify-between gap-4 p-5">
      <div>
        <Heading level={3} size="h3">
          <Link
            href={to(`/schools/${school.slug}`)}
            className="hover:underline focus-visible:underline"
          >
            <bdi lang={schoolTextLang(locale)}>{school.name}</bdi>
          </Link>
        </Heading>
        <p className="text-ink-muted text-sm">
          <bdi>{[city, country].filter(Boolean).join(" · ")}</bdi>
        </p>
        {why && <p className="mt-3 text-sm">{why}</p>}

        <h4 className="text-eyebrow text-ink-muted mt-4">{r.whyHeading}</h4>
        <ul className="mt-1 list-disc space-y-1 ps-5 text-sm">
          {school.matches.map((match) => (
            <li key={match.kind}>{matchText(match, copy, locale)}</li>
          ))}
        </ul>

        <h4 className="text-eyebrow text-ink-muted mt-4">{r.unknownHeading}</h4>
        <ul className="mt-1 list-disc space-y-1 ps-5 text-sm">
          {school.unknowns.map((unknown) => (
            <li key={unknown}>{copy.unknowns[unknown]}</li>
          ))}
        </ul>

        <h4 className="text-eyebrow text-ink-muted mt-4">{r.accreditations}</h4>
        <p className="text-sm">
          <bdi>
            {school.accreditationsListedBySchool.length > 0
              ? school.accreditationsListedBySchool.join(", ")
              : r.none}
          </bdi>
        </p>
      </div>
      <div>
        {school.prices.length > 0 && (
          <p className="text-sm tabular-nums">
            {r.from}{" "}
            {school.prices
              .map(
                (p) =>
                  `${formatMoney(p.lowestPriceMinor, p.currency, locale)} ${copy.units[p.unit] ?? p.unit}`,
              )
              .join(" · ")}
          </p>
        )}
        <Link
          href={to(`/schools/${school.slug}`)}
          // Several cards repeat this text; the school's name tells them apart.
          // The visible words come first, so "label in name" still holds.
          aria-label={`${r.view}: ${school.name}`}
          className={buttonClassName("secondary", "mt-3")}
        >
          {r.view}
        </Link>
      </div>
    </Card>
  );
}

/**
 * What the advisor answered, in words. Every statement here is either a fact
 * the catalogue returned, or a plainly labelled "not known".
 */
export function AdvisorResultView({
  result,
  locale,
  handoff,
}: {
  result: AdvisorResult;
  locale: Locale;
  /** What the visitor wrote that needs a person, and whether they can send it. */
  handoff?: { message: string; signedIn: boolean };
}) {
  const copy = ADVISOR_COPY[locale];
  const to = (path: string) => localizedHref(path, locale);
  const r = copy.results;
  const whyById = new Map(
    (result.narrative?.picks ?? []).map((pick) => [pick.schoolId, pick.why]),
  );

  return (
    <section
      aria-labelledby="advisor-result-title"
      data-outcome={result.outcome}
      className="mt-10"
    >
      <Heading level={2} size="h2" id="advisor-result-title">
        {r.heading}
      </Heading>

      {result.humanReview.length > 0 && (
        <div className="border-line bg-surface-sunken rounded-card mt-4 max-w-3xl border p-4 text-sm">
          <p>{r.person}</p>
          {handoff && handoff.message && (
            <div className="mt-3">
              <SendToTeam
                message={handoff.message}
                signedIn={handoff.signedIn}
                locale={locale}
              />
            </div>
          )}
        </div>
      )}

      {result.outcome === "unavailable" && (
        <div className="mt-4">
          <p className="text-sm">
            {r.unavailable[result.unavailableReason ?? "not_implemented"]}
          </p>
          <Link
            href={to("/schools")}
            className={buttonClassName("primary", "mt-4")}
          >
            {r.browse}
          </Link>
        </div>
      )}

      {result.outcome === "need_more_info" && (
        <div className="mt-4">
          <Heading level={3} size="h3">
            {r.needMore}
          </Heading>
          <p className="text-ink-muted mt-1 text-sm">{r.needMoreBody}</p>
          <ul className="mt-3 list-disc space-y-1 ps-5 text-sm">
            {result.questions.map((question) => (
              <li key={question}>{copy.questions[question]}</li>
            ))}
          </ul>
        </div>
      )}

      {result.outcome === "no_match" && (
        <div className="mt-4">
          <Heading level={3} size="h3">
            {r.noMatch}
          </Heading>
          <p className="text-ink-muted mt-1 text-sm">{r.noMatchBody}</p>
          <ul className="mt-3 list-disc space-y-1 ps-5 text-sm">
            {result.relaxations.map((relax) => (
              <li key={relax.dropped}>
                {r.relax(r.dropped[relax.dropped], relax.count)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.outcome === "recommendations" && result.narrative && (
        <div className="mt-4">
          <p className="max-w-3xl text-base">
            <bdi>{result.narrative.text}</bdi>
          </p>
          <p className="text-ink-muted mt-1 text-xs">
            {r.wording[result.narrative.source]}
            {result.narrative.model === "mock" && ` ${r.mock}`}
          </p>
          <ul className="mt-5 grid gap-4 md:grid-cols-2">
            {result.schools.map((school) => (
              <SchoolCard
                key={school.id}
                school={school}
                why={whyById.get(school.id)}
                locale={locale}
                copy={copy}
              />
            ))}
          </ul>
        </div>
      )}

      {result.excluded.length > 0 && (
        <div className="mt-6">
          <h3 className="text-eyebrow text-ink-muted">{r.excludedHeading}</h3>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-sm">
            {result.excluded.map((item) => (
              <li key={item.name}>
                <bdi>{r.excluded(item.name, item.reason)}</bdi>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.notices.length > 0 && (
        <ul className="text-ink-muted mt-8 max-w-3xl space-y-2 text-sm">
          {result.notices.map((notice) => (
            <li key={notice}>{copy.notices[notice]}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
