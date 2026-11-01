import { Container } from "@/components/ui/container";
import { Eyebrow, Heading } from "@/components/ui/heading";
import { TextLink } from "@/components/ui/text-link";
import { CITY_PHOTOS } from "@/lib/city-photos";
import type { Locale } from "@/lib/locale";

import { CREDITS_COPY } from "./credits-copy";

/** "new-york" -> "New York": the slug is the only city name this page needs. */
function cityLabel(slug: string): string {
  return slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Every city photograph with its photographer, licence and original. */
export function CreditsView({ locale }: { locale: Locale }) {
  const copy = CREDITS_COPY[locale];
  const rows = Object.entries(CITY_PHOTOS).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  return (
    <Container className="py-12 sm:py-16">
      <Eyebrow>{copy.eyebrow}</Eyebrow>
      <Heading level={1} size="h1" className="text-ink mt-3">
        {copy.title}
      </Heading>
      <p className="text-ink-muted mt-4 max-w-2xl text-lg leading-relaxed">
        {copy.lead}
      </p>

      <div className="border-line bg-surface rounded-card shadow-card mt-8 overflow-x-auto border">
        <table className="w-full min-w-xl text-start text-sm">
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
            {rows.map(([slug, photo]) => (
              <tr key={slug} className="border-line border-t">
                <th scope="row" className="px-4 py-3 text-start font-medium">
                  <span dir="ltr" lang="en">
                    {cityLabel(slug)}
                  </span>
                </th>
                <td className="px-4 py-3" dir="ltr" lang="en">
                  {photo.author}
                </td>
                <td className="px-4 py-3" dir="ltr" lang="en">
                  <TextLink href={photo.licenceUrl} external>
                    {photo.licence}
                  </TextLink>
                </td>
                <td className="px-4 py-3">
                  <TextLink href={photo.sourceUrl} external>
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
