import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { Accordion } from "@/components/ui/accordion";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import type { Locale } from "@/lib/locale";
import type {
  AccreditationRecord,
  CourseSummary,
} from "@/server/services/school-search.types";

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
  const format = dateFormat(locale);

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

/** Western digits in Arabic too, like every date on the site. */
const dateFormat = (locale: Locale) =>
  new Intl.DateTimeFormat(
    locale === "ar" ? "ar-u-nu-latn-ca-gregory" : "en-GB",
    {
      dateStyle: "long",
      timeZone: "UTC",
    },
  );

/**
 * Only a register that was opened may be called checked: `quality` or
 * `registration` with `confidence: "verified"` (the database also demands a
 * register URL and a date then). Everything else, including `claim_unverified`
 * whatever its confidence, is the school's own word (SECURITY.md,
 * product-integrity rules; `AccreditationRecord`).
 */
const isChecked = (r: AccreditationRecord) =>
  (r.kind === "quality" || r.kind === "registration") &&
  r.confidence === "verified";

/**
 * Accreditation as two different things: what we CHECKED against the issuing
 * body's register (with the date and a link), and what the school CLAIMS.
 * Never "state-recognised": nothing here is an approval by Bridge Knowledge.
 */
export function AccreditationContent({
  accreditations,
  records = [],
  locale,
}: {
  /** The legacy list of names the school reported. */
  accreditations: string[];
  records?: AccreditationRecord[];
  locale: Locale;
}) {
  const copy = SCHOOL_EXTRA_COPY[locale].accreditation;
  const format = dateFormat(locale);
  const checked = records.filter(isChecked);
  const recordBodies = new Set(records.map((r) => r.body.trim().toLowerCase()));
  // One entry per name, so a body with two unchecked kinds shows once.
  const claims = new Map<string, string>();
  for (const name of [
    ...records.filter((r) => !isChecked(r)).map((r) => r.body),
    // A name only the legacy list holds is still the school's claim.
    ...accreditations.filter((n) => !recordBodies.has(n.trim().toLowerCase())),
  ]) {
    const key = name.trim().toLowerCase();
    if (!claims.has(key)) claims.set(key, name);
  }

  return (
    <div className="space-y-6">
      {checked.length > 0 && (
        <div>
          <p className="text-ink-muted mb-4 max-w-prose text-sm">
            {copy.intro}
          </p>
          <p className="text-ink font-medium">{copy.checkedHeading}</p>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {checked.map((r, i) => {
              const registerLink = safeWebsiteUrl(r.registerUrl);
              return (
                <li
                  key={`${r.kind}:${r.body}:${i}`}
                  className="border-line bg-surface rounded-card shadow-card border p-4"
                >
                  <p className="text-ink font-medium">
                    <bdi>{r.body}</bdi>
                  </p>
                  <p className="text-ink-muted mt-1 text-sm">
                    {r.kind === "registration"
                      ? copy.kindRegistration
                      : copy.kindQuality}
                  </p>
                  <dl className="mt-2 space-y-1 text-sm">
                    {r.registrationNumber && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-ink-muted">
                          {copy.registrationNumber}
                        </dt>
                        <dd dir="ltr" className="text-ink">
                          {r.registrationNumber}
                        </dd>
                      </div>
                    )}
                    {r.registerShows && (
                      <div>
                        <dt className="text-ink-muted">{copy.registerShows}</dt>
                        <dd className="text-ink">
                          <bdi>{r.registerShows}</bdi>
                        </dd>
                      </div>
                    )}
                  </dl>
                  {r.checkedOn && (
                    <p className="text-ink-muted mt-2 text-sm">
                      {copy.checkedOn(format.format(new Date(r.checkedOn)))}
                    </p>
                  )}
                  {registerLink && (
                    <p className="mt-2 text-sm">
                      <TextLink href={registerLink} external locale={locale}>
                        {copy.registerLink}
                      </TextLink>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {(claims.size > 0 || checked.length === 0) && (
        <div>
          <p className="text-ink font-medium">{copy.claimHeading}</p>
          {claims.size > 0 ? (
            <>
              <ul className="mt-2 flex flex-wrap gap-2">
                {[...claims].map(([key, name]) => (
                  <li key={key}>
                    <Badge tone="warning">
                      <bdi>{name}</bdi>
                    </Badge>
                  </li>
                ))}
              </ul>
              <p className="text-ink-muted mt-2 max-w-prose text-sm">
                {copy.claimBody}
              </p>
            </>
          ) : (
            <p className="text-ink-muted mt-2 text-sm">{copy.none}</p>
          )}
        </div>
      )}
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
