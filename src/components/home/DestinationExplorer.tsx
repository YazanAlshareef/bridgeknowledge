import Link from "next/link";

import { PriceList } from "@/components/discovery/price-list";
import { MetaLine } from "@/components/discovery/meta-line";
import { CityCard } from "@/components/ui/city-card";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";
import type { CountryOption } from "@/server/services/destinations.types";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { CountryBanner } from "./CountryBanner";
import { HOME_COPY } from "./home-copy";
import { SectionHeading } from "./section-heading";

/** How many city tiles to show for one country. The rest are one click away. */
const MAX_CITY_TILES = 6;

/**
 * Country tabs over generated city cards and a short list of real schools.
 *
 * The "tabs" are links (`/?destination=gb#destinations`), not a client-side
 * widget: the chosen country lives in the URL, so it works without
 * JavaScript, survives a reload, and can be shared. That also makes them
 * navigation rather than an ARIA tablist, so the selected one is marked with
 * `aria-current`, which is what a link-based switcher should use.
 *
 * City tiles are CityCards: a generated contour drawing with the city's name,
 * labelled "Illustration" on its face. They are the page's imagery until real
 * photographs exist (D-0030), and each is a link to that city's schools. The
 * school rows are the schools' real lowest published prices, one line per
 * billing currency, never converted (D-0014).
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
  // The comma a screen reader pauses on, in the language's own form.
  const comma = isAr ? "،" : ",";
  const countryName = (c: CountryOption) =>
    isAr ? (c.nameAr ?? c.nameEn) : c.nameEn;

  const cities = [...selected.cities]
    .sort(
      (a, b) => b.schoolCount - a.schoolCount || a.slug.localeCompare(b.slug),
    )
    .slice(0, MAX_CITY_TILES);

  return (
    <section id="destinations" aria-labelledby="destinations-heading">
      <Container className="py-16 sm:py-24">
        <SectionHeading
          id="destinations-heading"
          title={copy.destinationsTitle}
          lead={copy.destinationsLead}
        />

        <nav aria-label={copy.countriesNav} className="mt-8">
          <ul className="flex flex-wrap gap-2">
            {countries.map((country) => {
              const isSelected = country.code === selected.code;
              return (
                <li key={country.code}>
                  <Link
                    href={`/?destination=${country.code}#destinations`}
                    scroll={false}
                    aria-current={isSelected ? "true" : undefined}
                    // "Australia, 3 schools": a phrase, not "Australia3". The
                    // visible text is contained in it (WCAG 2.5.3).
                    aria-label={`${countryName(country)}${comma} ${copy.schoolCount(country.schoolCount)}`}
                    className={cn(
                      "rounded-full border px-4 py-2 text-sm font-medium",
                      "inline-flex min-h-11 items-center gap-2",
                      isSelected
                        ? "border-ink bg-ink text-paper"
                        : "border-control-border text-ink hover:border-ink",
                    )}
                  >
                    <span>{countryName(country)}</span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "text-xs tabular-nums",
                        isSelected ? "text-paper" : "text-ink-muted",
                      )}
                    >
                      {country.schoolCount}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <CountryBanner
          code={selected.code}
          countryName={countryName(selected)}
          locale={locale}
        />

        {cities.length > 0 && (
          <ul className="mt-8 grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-5 sm:gap-y-8 lg:grid-cols-3">
            {cities.map((city) => {
              const name = isAr ? (city.nameAr ?? city.nameEn) : city.nameEn;
              return (
                <li key={city.id} data-reveal className="min-w-0">
                  <Link
                    href={`/schools?country=${selected.code}&city=${city.slug}`}
                    className="group bk-lift block"
                  >
                    {/* The card is a picture with its words in it; the link is
                        named "Brighton, United Kingdom, 1 school", not by the
                        picture's "Illustration: ..." label (the visible
                        "Illustration" tag stays on the card). */}
                    <div aria-hidden="true">
                      <CityCard
                        cityName={name}
                        countryName={countryName(selected)}
                        locale={locale}
                        seed={city.slug}
                      />
                    </div>
                    <span className="text-ink group-hover:text-accent mt-3 flex items-center justify-between gap-3 text-sm font-medium">
                      <span>
                        <VisuallyHidden>
                          {name}
                          {comma} {countryName(selected)}
                          {comma}{" "}
                        </VisuallyHidden>
                        {copy.schoolCount(city.schoolCount)}
                      </span>
                      <Icon name="arrow-right" size={18} className="bk-arrow" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {schools.length > 0 && (
          <div className="mt-14">
            <Heading level={3} size="h3" className="text-ink">
              {copy.schoolsIn(countryName(selected))}
            </Heading>
            <ul className="border-line mt-4 border-t">
              {schools.map((school) => (
                <li
                  key={school.id}
                  data-reveal
                  className="border-line flex flex-col gap-2 border-b py-5 sm:flex-row sm:items-start sm:justify-between sm:gap-x-8"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/schools/${school.slug}`}
                      className="text-ink hover:text-accent inline-flex min-h-6 items-center text-lg font-semibold pointer-coarse:min-h-11"
                    >
                      <bdi>{school.name}</bdi>
                    </Link>
                    <MetaLine
                      className="mt-1"
                      items={[
                        isAr
                          ? (school.city.nameAr ?? school.city.nameEn)
                          : school.city.nameEn,
                        countryName(selected),
                      ]}
                    />
                  </div>
                  <div className="shrink-0">
                    <span className="text-ink-muted block text-sm">
                      {copy.from}
                    </span>
                    <PriceList prices={school.prices} locale={locale} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-8">
          <TextLink
            href={`/schools?country=${selected.code}`}
            className="inline-flex min-h-6 items-center pointer-coarse:min-h-11"
          >
            {copy.viewCountry(countryName(selected), selected.schoolCount)}
          </TextLink>
        </p>
      </Container>
    </section>
  );
}
