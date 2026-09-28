import Link from "next/link";

import { SchoolCard } from "@/components/discovery/SchoolCard";
import { MetaLine } from "@/components/discovery/meta-line";
import type { Locale } from "@/lib/locale";
import type { CountryOption } from "@/server/services/destinations.types";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { HOME_COPY } from "./home-copy";
import { SectionHeading } from "./section-heading";

/**
 * Country tabs over real school cards — LSI's destination explorer.
 *
 * The "tabs" are links (`/?destination=gb#destinations`), not a client-side
 * widget: the chosen country lives in the URL, so it works without
 * JavaScript, survives a reload, and can be shared. That also makes them
 * navigation rather than an ARIA tablist, so the selected one is marked with
 * `aria-current`, which is what a link-based switcher should use.
 *
 * Prices on the cards are the schools' real lowest published prices, one line
 * per billing currency, never converted (D-0014) — LSI's "Courses from €420",
 * made honest across currencies.
 */
export function DestinationExplorer({
  locale,
  countries,
  selected,
  schools,
}: {
  locale: Locale;
  countries: CountryOption[];
  selected: CountryOption;
  schools: SchoolSearchResult[];
}) {
  const copy = HOME_COPY[locale];
  const isAr = locale === "ar";
  const countryName = (c: CountryOption) =>
    isAr ? (c.nameAr ?? c.nameEn) : c.nameEn;

  return (
    <section id="destinations" aria-labelledby="destinations-heading">
      <SectionHeading
        id="destinations-heading"
        title={copy.destinationsTitle}
        lead={copy.destinationsLead}
      />

      <nav aria-label={copy.countriesNav} className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {countries.map((country) => {
            const isSelected = country.code === selected.code;
            return (
              <li key={country.code}>
                <Link
                  href={`/?destination=${country.code}#destinations`}
                  scroll={false}
                  aria-current={isSelected ? "true" : undefined}
                  className={
                    isSelected
                      ? "bg-primary text-ink-inverted rounded-token border-primary inline-flex items-center gap-2 border px-4 py-2 text-sm font-semibold"
                      : "border-border-subtle text-ink hover:border-primary rounded-token inline-flex items-center gap-2 border px-4 py-2 text-sm font-medium"
                  }
                >
                  {countryName(country)}
                  <span
                    className={
                      isSelected
                        ? "text-ink-inverted text-xs tabular-nums"
                        : "text-ink-muted text-xs tabular-nums"
                    }
                  >
                    {country.schoolCount}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <MetaLine
        className="text-ink-muted mt-5 text-sm"
        items={selected.cities.map((city) =>
          isAr ? (city.nameAr ?? city.nameEn) : city.nameEn,
        )}
      />

      <ul className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {schools.map((school) => (
          <li key={school.id} className="flex">
            <SchoolCard school={school} locale={locale} className="w-full" />
          </li>
        ))}
      </ul>

      <Link
        href={`/schools?country=${selected.code}`}
        className="text-primary mt-6 inline-flex items-center gap-1 text-sm font-semibold hover:underline"
      >
        {copy.viewCountry(countryName(selected), selected.schoolCount)}
        <span aria-hidden="true" className="inline-block rtl:rotate-180">
          →
        </span>
      </Link>
    </section>
  );
}
