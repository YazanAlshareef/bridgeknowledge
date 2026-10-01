import Link from "next/link";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CityCard } from "@/components/ui/city-card";
import { FactList, type Fact } from "@/components/ui/fact-list";
import { PriceTag } from "@/components/ui/price-tag";
import { cn } from "@/lib/cn";
import { direction, intlLocale, type Locale } from "@/lib/locale";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { courseTypeLabel } from "./catalog-labels";
import { MetaLine } from "./meta-line";
import { priceTagUnit } from "./price-list";
import { SaveSchoolButton } from "./SaveSchoolButton";
import { DISCOVERY_COPY } from "./search-copy";

/** How many course-type badges a card shows before it says "+n more". */
const MAX_TYPE_BADGES = 3;

/** What the card needs to draw the save heart; omit it to draw none. */
export interface SchoolCardSave {
  signedIn: boolean;
  saved: boolean;
  /** The shortlist rows for this school (needed to remove it). */
  itemIds: readonly string[];
  /** The page to come back to after signing in. */
  returnTo: string;
}

export interface SchoolCardProps {
  school: SchoolSearchResult;
  locale?: Locale;
  save?: SchoolCardSave;
  className?: string;
}

/** City name in the requested locale, falling back to whichever one exists. */
function localisedName(
  locale: Locale,
  nameEn: string | null,
  nameAr: string | null,
): string | null {
  return locale === "ar" ? (nameAr ?? nameEn) : (nameEn ?? nameAr);
}

/**
 * "A, B and C" in the page's language, with each name its own `<bdi>`: the
 * school writes its accreditations in English, and an isolate keeps their
 * punctuation put inside an Arabic line.
 */
function accreditationList(accreditations: string[], locale: Locale) {
  const formatter = new Intl.ListFormat(intlLocale(locale), {
    style: "short",
    type: "unit",
  });
  let index = 0;
  return formatter
    .formatToParts(accreditations)
    .map((part, position) =>
      part.type === "element" ? (
        <bdi key={position}>{accreditations[index++]}</bdi>
      ) : (
        <span key={position}>{part.value}</span>
      ),
    );
}

/**
 * One school in the results.
 *
 * Presentational and server-rendered: it fetches nothing and owns no state
 * (the save heart is the one client island, and is optional). The whole card
 * is one link, the school's name, stretched over the card with a pseudo
 * element; the save button sits above it. Every fact on it is something the
 * search service computed from published courses, and nothing is converted,
 * summed or ranked across currencies: a school that prices in two currencies
 * shows two lines.
 *
 * Accreditations are the school's own claims and are worded that way.
 */
export function SchoolCard({
  school,
  locale = "en",
  save,
  className,
}: SchoolCardProps) {
  const isAr = locale === "ar";
  const copy = DISCOVERY_COPY[locale].card;
  const cityName = localisedName(
    locale,
    school.city.nameEn,
    school.city.nameAr,
  );
  const countryName = localisedName(
    locale,
    school.country.nameEn,
    school.country.nameAr,
  );
  const href = `/schools/${school.slug}`;

  const facts: Fact[] = [
    ...(school.lessonsPerWeek
      ? [
          {
            label: copy.lessons,
            value: copy.lessonsRange(
              school.lessonsPerWeek.min,
              school.lessonsPerWeek.max,
            ),
          },
        ]
      : []),
    {
      label: copy.length,
      value: copy.weeks(school.weeks.min, school.weeks.max),
    },
    {
      label: copy.entryLevel,
      // Null means no published course sets a minimum: open to every level.
      value: school.minEntryLevel ?? copy.allLevels,
    },
    ...(school.ageRange
      ? [
          {
            label: copy.ages,
            value: copy.ageRange(school.ageRange.min, school.ageRange.max),
          },
        ]
      : []),
  ];

  const shownTypes = school.courseTypes.slice(0, MAX_TYPE_BADGES);
  const hiddenTypes = school.courseTypes.length - shownTypes.length;

  let media: ReactNode;
  if (school.coverImageUrl) {
    media =
      (
        /*
         * A plain <img>, not next/image: school photographs are third-party
         * URLs on hosts not known ahead of time. It is `absolute inset-0`
         * inside an aspect-ratio box, which is load-bearing: an in-flow image
         * contributes its intrinsic size (a 1200px photo) to every flex and
         * grid ancestor's automatic minimum width and forced a horizontal
         * scrollbar on phones. Out of flow, it contributes nothing.
         */
        <div className="bg-surface-sunken rounded-card relative aspect-[21/9] overflow-hidden md:aspect-[4/3]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={school.coverImageUrl}
            alt={school.coverImageAlt ?? ""}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
      );
  } else {
    // Until real photographs exist (D-0030): a labelled drawing of the city.
    // One element: a strip above the details on a phone, a tile beside them from `md`.
    const names = {
      cityName: cityName ?? school.name,
      countryName: countryName ?? "",
      locale,
      seed: school.city.slug,
    };
    media = <CityCard variant="card" {...names} />;
  }

  return (
    <Card
      as="article"
      interactive
      dir={direction(locale)}
      lang={locale}
      className={cn("flex min-w-0 flex-col md:flex-row", className)}
    >
      <div className="p-3 md:w-64 md:shrink-0 md:p-4 md:pe-0">{media}</div>

      <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 md:p-5">
        <div className="pe-12">
          <MetaLine
            items={[
              cityName && (
                <span className="text-ink font-medium">{cityName}</span>
              ),
              countryName,
              school.yearFounded && copy.established(school.yearFounded),
            ]}
          />
          <h3 className="text-h3 mt-1 font-semibold text-balance rtl:tracking-normal">
            <Link
              href={href}
              prefetch={false}
              className="hover:text-accent after:rounded-card after:absolute after:inset-0"
            >
              <bdi>{school.name}</bdi>
            </Link>
          </h3>

          {school.courseTypes.length > 0 && (
            <ul
              aria-label={copy.courseTypes}
              className="mt-3 flex flex-wrap gap-2"
            >
              {shownTypes.map((type) => (
                <li key={type}>
                  <Badge>{courseTypeLabel(type, isAr)}</Badge>
                </li>
              ))}
              {hiddenTypes > 0 && (
                <li>
                  <Badge>{copy.moreTypes(hiddenTypes)}</Badge>
                </li>
              )}
            </ul>
          )}
        </div>

        {school.summary && (
          <p className="text-ink-muted line-clamp-2 text-sm leading-relaxed">
            {/* Listings are written by the school, usually in English. <bdi>
                isolates that run inside an Arabic card, so its full stop
                stays at the end of the sentence. */}
            <bdi>{school.summary}</bdi>
          </p>
        )}

        <FactList
          items={facts}
          // Values sit on one line across the row even when a label wraps.
          className="[&_dd]:text-base [&_dd]:font-medium [&>div]:flex [&>div]:flex-col [&>div]:justify-between"
        />

        <div className="border-line mt-auto flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t pt-4">
          <div className="min-w-0 flex-1 basis-56">
            {school.accreditations.length > 0 && (
              // The school's own claims, as plain text: never a badge or a
              // tick, which would say the platform checked them.
              <p className="text-ink-muted text-sm">
                {copy.reported}{" "}
                <span className="text-ink">
                  {accreditationList(school.accreditations, locale)}
                </span>
              </p>
            )}
          </div>

          <div className="text-start">
            <p className="text-ink-muted text-sm">{copy.from}</p>
            {school.prices.length === 0 ? (
              <PriceTag amountMinor={null} currency={null} locale={locale} />
            ) : (
              school.prices.map((price) => (
                <p key={`${price.currency}-${price.unit}`}>
                  <PriceTag
                    amountMinor={price.lowestPriceMinor}
                    currency={price.currency}
                    locale={locale}
                    unit={priceTagUnit(price.unit)}
                    className="text-lg"
                  />
                </p>
              ))
            )}
          </div>
        </div>
      </div>

      {save && (
        <div className="absolute end-3 top-3 z-10">
          <SaveSchoolButton
            schoolId={school.id}
            schoolName={school.name}
            signedIn={save.signedIn}
            initiallySaved={save.saved}
            shortlistItemIds={save.itemIds}
            returnTo={save.returnTo}
            locale={locale}
            variant="icon"
          />
        </div>
      )}
    </Card>
  );
}
