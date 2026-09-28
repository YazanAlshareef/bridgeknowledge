import type { ReactNode } from "react";

import { PriceList } from "./price-list";
import { direction, type Locale } from "@/lib/locale";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

export interface ComparisonTableProps {
  schools: SchoolSearchResult[];
  locale?: Locale;
  onRemoveSchool?: (slug: string) => void;
  onSelectSchool?: (slug: string) => void;
}

function localisedName(
  locale: Locale,
  nameEn: string | null,
  nameAr: string | null,
): string | null {
  return locale === "ar" ? (nameAr ?? nameEn) : (nameEn ?? nameAr);
}

/**
 * A side-by-side comparison of shortlisted schools.
 *
 * Never sums or compares prices across schools numerically — currencies
 * differ by destination country, and a bare number next to another bare
 * number invites exactly that mistake. Each cell states its own currency.
 */
export function ComparisonTable({
  schools,
  locale = "en",
  onRemoveSchool,
  onSelectSchool,
}: ComparisonTableProps) {
  const isAr = locale === "ar";

  if (schools.length === 0) {
    return (
      <div
        dir={direction(locale)}
        lang={locale}
        className="border-border-subtle bg-surface-muted rounded-token-lg text-ink-muted p-8 text-center text-sm"
      >
        {isAr
          ? "لم يتم تحديد أي معاهد للمقارنة بعد."
          : "No schools selected for comparison yet."}
      </div>
    );
  }

  const rows: Array<{
    label: string;
    render: (school: SchoolSearchResult) => ReactNode;
  }> = [
    {
      label: isAr ? "الرسوم تبدأ من" : "Starting tuition",
      // One line per currency. Columns are never compared numerically — see
      // PriceList, and the note at the top of this file.
      render: (school) => <PriceList prices={school.prices} locale={locale} />,
    },
    {
      label: isAr ? "الدورات المتاحة" : "Active courses",
      render: (school) => (
        <span className="tabular-nums">{school.activeCourseCount}</span>
      ),
    },
    {
      label: isAr ? "سنة التأسيس" : "Year founded",
      render: (school) => (
        <span className="tabular-nums">
          {school.yearFounded ?? (isAr ? "غير محدد" : "Not specified")}
        </span>
      ),
    },
    {
      label: isAr ? "الموقع" : "Location",
      render: (school) => {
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
        return (
          <>
            <div>{cityName}</div>
            <div className="text-ink-muted">
              {countryName} ({school.country.code.toUpperCase()})
            </div>
          </>
        );
      },
    },
    {
      label: isAr
        ? "الاعتمادات (بيانات ذاتية)"
        : "Accreditations (self-reported)",
      render: (school) =>
        school.accreditations.length > 0 ? (
          <span>{school.accreditations.join(" · ")}</span>
        ) : (
          <span className="text-ink-muted">
            {isAr ? "لم تُذكر" : "None reported"}
          </span>
        ),
    },
    {
      label: isAr ? "نبذة" : "Summary",
      render: (school) => (
        <span className="text-ink-muted leading-relaxed">
          {school.summary ? (
            <bdi>{school.summary}</bdi>
          ) : isAr ? (
            "لا تتوفر نبذة"
          ) : (
            "No summary available"
          )}
        </span>
      ),
    },
  ];

  return (
    <div
      dir={direction(locale)}
      lang={locale}
      // `overflow-x-auto` alone makes THIS div scroll horizontally, but does
      // not stop the table's intrinsic width from being counted when some
      // ancestor further up computes ITS OWN width from content — `min-w-0`
      // does not fix this either, because that only changes how small an
      // element may be squeezed by a definite containing size, not what
      // width it reports upward while that containing size is still being
      // worked out. `contain: inline-size` is the property actually meant
      // for this: it tells layout that this box's own content must not be
      // allowed to influence any ancestor's size in the inline direction, so
      // the wide table (an 11rem label column, 7rem on phones, plus 220px per
      // school column) scrolls inside its own box instead of forcing the
      // whole page wider than a 390px phone viewport. Confirmed by
      // rendering this component inside a flex-column page (as
      // `src/app/layout.tsx`'s `<body>` already is) and measuring
      // `document.documentElement.scrollWidth` with Playwright before and
      // after — not assumed from reading the component alone.
      className="w-full overflow-x-auto [contain:inline-size]"
    >
      {/* The criterion column is sticky (start edge, so it works in both
          directions): on a phone the school columns scroll under it and each
          row keeps its label in view. */}
      <table className="w-full border-collapse text-start text-sm">
        <caption className="sr-only">
          {isAr
            ? "مقارنة بين المعاهد المحددة"
            : "Comparison of selected schools"}
        </caption>
        <thead>
          <tr className="border-border-subtle border-b">
            <th
              scope="col"
              className="bg-surface-muted text-ink-muted sticky start-0 z-10 w-28 p-4 text-start font-medium sm:w-44"
            >
              {isAr ? "المعيار" : "Criterion"}
            </th>
            {schools.map((school) => (
              <th
                key={school.id}
                scope="col"
                className="bg-surface-raised min-w-[220px] p-4 text-start align-top font-normal"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-ink text-sm font-semibold">
                    {/* Without a select handler (a server-rendered page),
                        the name is a plain link to the school. */}
                    {onSelectSchool ? (
                      <bdi>{school.name}</bdi>
                    ) : (
                      <a
                        href={`/schools/${school.slug}`}
                        className="hover:text-primary underline-offset-2 hover:underline"
                      >
                        <bdi>{school.name}</bdi>
                      </a>
                    )}
                  </h4>
                  {onRemoveSchool && (
                    <button
                      type="button"
                      onClick={() => onRemoveSchool(school.slug)}
                      aria-label={
                        isAr
                          ? `إزالة ${school.name} من المقارنة`
                          : `Remove ${school.name}`
                      }
                      className="text-ink-muted hover:text-danger text-sm"
                    >
                      ✕
                    </button>
                  )}
                </div>
                {onSelectSchool && (
                  <button
                    type="button"
                    onClick={() => onSelectSchool(school.slug)}
                    className="border-border-subtle bg-surface-raised text-ink hover:bg-surface-muted rounded-token mt-3 border px-3 py-1 text-sm font-medium"
                  >
                    {isAr ? "عرض التفاصيل" : "View details"}
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-border-subtle divide-y">
          {rows.map((row) => (
            <tr key={row.label}>
              <th
                scope="row"
                className="bg-surface-muted text-ink-muted sticky start-0 z-10 p-4 text-start align-top font-medium"
              >
                {row.label}
              </th>
              {schools.map((school) => (
                <td key={school.id} className="p-4 align-top">
                  {row.render(school)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
