import { Container } from "@/components/ui/container";
import { Eyebrow, Heading } from "@/components/ui/heading";
import { TextLink } from "@/components/ui/text-link";
import { CITY_PHOTOS } from "@/lib/city-photos";
import { COUNTRY_PHOTOS } from "@/lib/country-photos";
import { HERO_PHOTO } from "@/lib/hero-photo";
import type { Locale } from "@/lib/locale";

import { CREDITS_COPY } from "./credits-copy";

/**
 * English country names for the credits table, keyed by lower-case ISO code.
 * A test checks that every destination country in the seed and the merged
 * catalogue has an entry here.
 */
export const COUNTRY_NAMES: Record<string, string> = {
  au: "Australia",
  ca: "Canada",
  gb: "United Kingdom",
  ie: "Ireland",
  mt: "Malta",
  nz: "New Zealand",
  sa: "Saudi Arabia",
  us: "United States",
};
const LABEL_OVERRIDES: Record<string, string> = { "st-julians": "St Julian's" };

/**
 * A code with no entry in COUNTRY_NAMES falls back to the upper-case ISO code
 * ("NZ"), which is still correct and still identifies the row; the unit test
 * is what stops that fallback being reached for a real destination.
 */
export function countryLabel(code: string): string {
  return COUNTRY_NAMES[code] ?? code.toUpperCase();
}

/** "new-york" -> "New York": the slug is the only city name this page needs. */
function cityLabel(slug: string): string {
  if (LABEL_OVERRIDES[slug]) return LABEL_OVERRIDES[slug];
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Every city photograph with its photographer, licence and original. */
export function CreditsView({ locale }: { locale: Locale }) {
  const copy = CREDITS_COPY[locale];
  const cities = Object.entries(CITY_PHOTOS)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([slug, photo]) => ({
      slug,
      photo,
      label: cityLabel(slug),
      lang: "en" as const,
    }));
  const countries = Object.entries(COUNTRY_PHOTOS)
    .map(([code, photo]) => ({
      slug: `country-${code}`,
      photo,
      label: countryLabel(code),
      lang: "en" as const,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  // The homepage banner is a photograph of London; its row is in the reader's language.
  const rows = [
    ...cities,
    ...countries,
    { slug: "home-hero", photo: HERO_PHOTO, label: copy.heroRow, lang: locale },
  ];

  return (
    <Container className="py-12 sm:py-16">
      <Eyebrow>{copy.eyebrow}</Eyebrow>
      <Heading level={1} size="h1" className="text-ink mt-3">
        {copy.title}
      </Heading>
      <p className="text-ink-muted mt-4 max-w-2xl text-lg leading-relaxed">
        {copy.lead}
      </p>

      {/* A phone gets one card per photograph; the table starts at `sm`. */}
      <ul className="mt-8 grid gap-3 sm:hidden">
        {rows.map(({ slug, photo, label, lang }) => (
          <li
            key={slug}
            className="border-line bg-surface rounded-card shadow-card min-w-0 border p-4"
          >
            <p
              className="text-ink font-medium"
              dir={lang === "en" ? "ltr" : undefined}
              lang={lang}
            >
              {label}
            </p>
            <dl className="mt-2 space-y-1 text-sm break-words">
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">{copy.tableAuthor}</dt>
                <dd dir="ltr" lang="en" className="min-w-0 text-end">
                  {photo.author}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">{copy.tableLicence}</dt>
                <dd dir="ltr" lang="en" className="min-w-0 text-end">
                  <TextLink href={photo.licenceUrl} external locale={locale}>
                    {photo.licence}
                  </TextLink>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-ink-muted">{copy.tableSource}</dt>
                <dd className="min-w-0 text-end">
                  <TextLink href={photo.sourceUrl} external locale={locale}>
                    {copy.source}
                  </TextLink>
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      <div className="border-line bg-surface rounded-card shadow-card mt-8 hidden overflow-x-auto border sm:block">
        <table className="w-full text-start text-sm">
          <thead className="bg-surface-sunken text-ink-muted">
            <tr>
              <th scope="col" className="px-4 py-3 text-start font-medium">
                {copy.tableCity}
              </th>
              <th scope="col" className="px-4 py-3 text-start font-medium">
                {copy.tableAuthor}
              </th>
              <th scope="col" className="px-4 py-3 text-start font-medium">
                {copy.tableLicence}
              </th>
              <th scope="col" className="px-4 py-3 text-start font-medium">
                {copy.tableSource}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ slug, photo, label, lang }) => (
              <tr key={slug} className="border-line border-t">
                <th scope="row" className="px-4 py-3 text-start font-medium">
                  <span dir={lang === "en" ? "ltr" : undefined} lang={lang}>
                    {label}
                  </span>
                </th>
                <td className="px-4 py-3" dir="ltr" lang="en">
                  {photo.author}
                </td>
                <td className="px-4 py-3" dir="ltr" lang="en">
                  <TextLink href={photo.licenceUrl} external locale={locale}>
                    {photo.licence}
                  </TextLink>
                </td>
                <td className="px-4 py-3">
                  <TextLink href={photo.sourceUrl} external locale={locale}>
                    {copy.source}
                  </TextLink>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-ink-muted mt-6 max-w-2xl text-sm leading-relaxed">
        {copy.note}
      </p>
    </Container>
  );
}
