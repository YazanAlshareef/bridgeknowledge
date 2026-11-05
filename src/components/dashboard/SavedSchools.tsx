import Link from "next/link";

import { PriceTag } from "@/components/ui/price-tag";
import { Heading } from "@/components/ui/heading";
import { priceTagUnit } from "@/components/discovery/price-list";
import { TextLink } from "@/components/ui/text-link";
import type { Locale } from "@/lib/locale";
import type { ShortlistEntry } from "@/server/services/shortlist.service";

import { DASHBOARD_COPY } from "./dashboard-copy";

/**
 * The dashboard's saved schools, as a short summary: how many, a link to
 * compare when there are two or more, and one row per saved entry with its
 * place and every price line it has, each in its own currency and unit (no
 * sum, no conversion). The count is of distinct schools, as the comparison
 * page counts them: a school saved twice for two courses is one school.
 */
export function SavedSchools({
  entries,
  locale,
}: {
  entries: readonly ShortlistEntry[];
  locale: Locale;
}) {
  const copy = DASHBOARD_COPY[locale];
  const isAr = locale === "ar";
  // Only schools still listed count: the comparison drops the others.
  const schoolCount = new Set(
    entries
      .filter((entry) => entry.school.status === "published")
      .map((entry) => entry.school.id),
  ).size;

  return (
    <div id="saved">
      <Heading level={2} size="h3" id="shortlist-heading">
        {copy.saved}
      </Heading>

      {entries.length === 0 ? (
        <div className="bg-surface-sunken rounded-card mt-4 p-5">
          <p className="text-ink font-medium">{copy.savedEmptyTitle}</p>
          <p className="text-ink-muted mt-1 text-sm">{copy.savedEmpty}</p>
        </div>
      ) : (
        <>
          <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span className="text-ink-muted tabular-nums">
              {copy.savedCount(schoolCount)}
            </span>
            {schoolCount >= 2 && (
              <TextLink
                href="/compare"
                className="inline-flex min-h-9 items-center font-medium pointer-coarse:min-h-11"
              >
                {copy.compare}
              </TextLink>
            )}
          </p>
          <ul className="mt-4 space-y-3">
            {entries.map((entry) =>
              entry.school.status !== "published" ? (
                <li key={entry.id}>
                  {/* Kept for the student, but greyed and not a link: there is
                      no page, no apply and no compare for it any more. */}
                  <div className="border-line bg-surface-sunken rounded-card text-ink-muted block min-w-0 border p-4">
                    <span className="block font-medium wrap-anywhere">
                      <bdi>{entry.school.name}</bdi>
                    </span>
                    <span className="mt-1 block text-sm">
                      {copy.noLongerListed}
                    </span>
                  </div>
                </li>
              ) : (
                <li key={entry.id}>
                  <Link
                    href={`/schools/${entry.school.slug}`}
                    className="border-line bg-surface hover:border-line-strong rounded-card block min-w-0 border p-4"
                  >
                    <span className="text-ink block font-medium wrap-anywhere">
                      <bdi>{entry.school.name}</bdi>
                    </span>
                    <span className="text-ink-muted block text-sm wrap-anywhere">
                      <bdi>
                        {isAr
                          ? `${entry.school.cityNameAr ?? entry.school.cityNameEn}، ${entry.school.countryNameAr ?? entry.school.countryNameEn}`
                          : `${entry.school.cityNameEn}, ${entry.school.countryNameEn}`}
                      </bdi>
                    </span>
                    {entry.course && (
                      <span className="text-ink-muted block text-sm wrap-anywhere">
                        <bdi>{entry.course.name}</bdi>
                      </span>
                    )}
                    {/* Every currency, one per line: showing only the first
                      would hide a school's riyal-priced intake behind its
                      sterling one. */}
                    {entry.prices.map((price) => (
                      <span
                        key={`${price.currency}-${price.unit}`}
                        className="mt-2 block text-sm"
                      >
                        <PriceTag
                          from
                          amountMinor={price.lowestPriceMinor}
                          currency={price.currency}
                          locale={locale}
                          unit={priceTagUnit(price.unit)}
                        />
                      </span>
                    ))}
                  </Link>
                </li>
              ),
            )}
          </ul>
        </>
      )}
    </div>
  );
}
