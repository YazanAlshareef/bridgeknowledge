import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { Accordion } from "@/components/ui/accordion";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";
import type { CourseSummary } from "@/server/services/school-search.types";

import { intakeRows, requirementRows } from "./requirements";
import { SCHOOL_EXTRA_COPY } from "./school-extra-copy";
import { safeWebsiteUrl } from "./school-sections";

/** Entry requirements per course, and the start dates (none are published yet). */
export function RequirementsContent({
  courses,
  locale,
  websiteUrl = null,
}: {
  courses: CourseSummary[];
  locale: Locale;
  /** The school's own site, linked from the empty start-dates state. */
  websiteUrl?: string | null;
}) {
  const copy = SCHOOL_EXTRA_COPY[locale].requirements;
  const rows = requirementRows(courses, locale);
  const intakes = intakeRows(courses);
  const noDateNotes = courses.filter((c) => c.intakeNote?.trim());
  const datesLink = safeWebsiteUrl(websiteUrl);
  const format = new Intl.DateTimeFormat(
    // Western digits in Arabic too, like every date on the site.
    locale === "ar" ? "ar-u-nu-latn-ca-gregory" : "en-GB",
    { dateStyle: "long", timeZone: "UTC" },
  );

  return (
    <div className="space-y-6">
      <p className="text-ink-muted max-w-prose text-sm">{copy.intro}</p>
      {rows.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((row) => (
            <li
              key={row.name}
              className="border-line bg-surface rounded-card shadow-card border p-4"
            >
              <p className="text-ink font-medium">
                <bdi>{row.name}</bdi>
              </p>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-muted">{copy.level}</dt>
                  <dd dir="ltr" className="text-ink">
                    {row.level ?? copy.notPublished}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-muted">{copy.age}</dt>
                  <dd className="text-ink">
                    {row.age
                      ? copy.ageRange(row.age.min, row.age.max)
                      : copy.notPublished}
                  </dd>
                </div>
                {row.placementTest !== null && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-muted">{copy.placement}</dt>
                    <dd className="text-ink">
                      {row.placementTest ? copy.placementYes : copy.placementNo}
                    </dd>
                  </div>
                )}
              </dl>
              {row.documents.length > 0 && (
                <p className="text-ink-muted mt-2 text-sm">
                  <span className="font-medium">{copy.documents}: </span>
                  <bdi>{row.documents.join(", ")}</bdi>
                </p>
              )}
              {row.note && (
                <p className="text-ink-muted mt-2 text-sm">
                  <span className="font-medium">{copy.note}: </span>
                  <bdi>{row.note}</bdi>
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="bg-accent-2-subtle rounded-card flex items-start gap-3 p-4">
        <Icon
          name="calendar"
          size={20}
          className="text-accent-2-strong mt-0.5 shrink-0"
        />
        <div>
          <p className="text-ink font-medium">{copy.startDatesHeading}</p>
          {intakes.length > 0 ? (
            <>
              <ul className="text-ink mt-2 space-y-1 text-sm">
                {intakes.map((row) => (
                  <li key={row.name}>
                    <bdi className="font-medium">{row.name}</bdi>
                    {": "}
                    {row.dates
                      .map((date) => format.format(new Date(date)))
                      .join(locale === "ar" ? "، " : ", ")}
                    {row.note && (
                      <span className="text-ink-muted">
                        {" "}
                        (<bdi>{row.note}</bdi>)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="text-ink-muted mt-2 text-sm">
                {copy.startDatesNote}
              </p>
            </>
          ) : (
            <>
              <p className="text-ink-muted mt-1 text-sm">{copy.startDates}</p>
              {noDateNotes.length > 0 && (
                <ul className="text-ink mt-2 space-y-1 text-sm">
                  {noDateNotes.map((c) => (
                    <li key={c.id}>
                      <bdi className="font-medium">{c.name}</bdi>
                      {": "}
                      <bdi>{c.intakeNote}</bdi>
                    </li>
                  ))}
                </ul>
              )}
              {datesLink && (
                <p className="mt-2 text-sm">
                  <TextLink href={datesLink} external locale={locale}>
                    {copy.startDatesLink}
                  </TextLink>
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Accreditation as three different things, only the first of which we hold:
 * a CLAIM by the school, a CHECK by us, and a REGISTRATION number. Never
 * "state-recognised": the platform checks nothing yet.
 */
export function AccreditationContent({
  accreditations,
  locale,
}: {
  accreditations: string[];
  locale: Locale;
}) {
  const copy = SCHOOL_EXTRA_COPY[locale].accreditation;
  const kinds = [
    { label: copy.claimLabel, body: copy.claimBody, on: true },
    { label: copy.verifiedLabel, body: copy.verifiedBody, on: false },
    { label: copy.registrationLabel, body: copy.registrationBody, on: false },
  ];

  return (
    <div className="space-y-6">
      <p className="text-ink-muted max-w-prose text-sm">{copy.intro}</p>
      <div>
        <p className="text-ink font-medium">{copy.listHeading}</p>
        {accreditations.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {accreditations.map((name) => (
              <li key={name}>
                <Badge tone="warning">
                  <bdi>{name}</bdi>
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-muted mt-2 text-sm">{copy.none}</p>
        )}
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {kinds.map((kind) => (
          <li
            key={kind.label}
            className={cn(
              "rounded-card border p-4",
              kind.on
                ? "border-line bg-surface shadow-card"
                : "border-line bg-surface-sunken",
            )}
          >
            <p className="text-ink flex items-center gap-2 font-medium">
              <Icon
                name={kind.on ? "info" : "clock"}
                size={18}
                className="text-ink-muted shrink-0"
              />
              {kind.label}
            </p>
            <p className="text-ink-muted mt-2 text-sm">{kind.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A way into the other schools of this city. */
export function CityContent({
  cityName,
  countryName,
  countryCode,
  citySlug,
  locale,
}: {
  cityName: string;
  countryName: string;
  countryCode: string;
  citySlug: string;
  locale: Locale;
}) {
  const copy = SCHOOL_EXTRA_COPY[locale].city;
  return (
    <div className="space-y-4">
      <p className="text-ink max-w-prose">{copy.body(cityName, countryName)}</p>
      <Link
        href={`/schools?country=${countryCode}&city=${citySlug}`}
        className={buttonClassName("secondary")}
      >
        {copy.link(cityName)}
      </Link>
    </div>
  );
}

/** The school's own website and where its facts come from. */
export function LinksContent({
  websiteUrl,
  locale,
}: {
  websiteUrl: string | null;
  locale: Locale;
}) {
  const copy = SCHOOL_EXTRA_COPY[locale].links;
  const website = safeWebsiteUrl(websiteUrl);
  return (
    <div className="space-y-3">
      <p className="text-ink-muted max-w-prose text-sm">{copy.sourceNote}</p>
      <p>
        {website ? (
          <TextLink href={website} external locale={locale}>
            {copy.website}
          </TextLink>
        ) : (
          <span className="text-ink-muted text-sm">{copy.noWebsite}</span>
        )}
      </p>
    </div>
  );
}

export function FaqContent({ locale }: { locale: Locale }) {
  const copy = SCHOOL_EXTRA_COPY[locale].faq;
  return (
    <Accordion
      name="school-faq"
      items={copy.items.map((item) => ({
        title: item.q,
        content: <p className="max-w-prose">{item.a}</p>,
      }))}
    />
  );
}
