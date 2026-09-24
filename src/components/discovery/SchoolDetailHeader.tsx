import { formatMoney } from "@/lib/format-money";
import { direction, type Locale } from "@/lib/locale";
import type { SchoolDetailResult } from "@/server/services/school-search.types";

import { AccreditationLine, MetaLine } from "./meta-line";

export interface SchoolDetailHeaderProps {
  school: SchoolDetailResult;
  locale?: Locale;
  onBack?: () => void;
}

/** City/country/founding-year name in the requested locale, with fallback. */
function localisedName(
  locale: Locale,
  nameEn: string | null,
  nameAr: string | null,
): string | null {
  return locale === "ar" ? (nameAr ?? nameEn) : (nameEn ?? nameAr);
}

/**
 * The header of a school's detail page: cover photo, name, location, tuition
 * summary and the school's self-reported accreditations.
 */
export function SchoolDetailHeader({
  school,
  locale = "en",
  onBack,
}: SchoolDetailHeaderProps) {
  const isAr = locale === "ar";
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
  const lowestCourse = school.courses.reduce<
    (typeof school.courses)[number] | null
  >((lowest, course) => {
    if (!lowest || course.priceAmountMinor < lowest.priceAmountMinor)
      return course;
    return lowest;
  }, null);

  return (
    <header
      dir={direction(locale)}
      lang={locale}
      className="border-border-subtle bg-surface-raised rounded-token-lg min-w-0 overflow-hidden border"
    >
      {school.coverImageUrl && (
        // `absolute inset-0` inside an `aspect-[5/2]` wrapper, not a sized
        // img directly: see the comment in SchoolCard.tsx for why that is
        // what actually stops the image's intrinsic size from forcing a
        // flex/grid ancestor wider than the viewport.
        <div className="bg-surface-muted relative aspect-[5/2] w-full overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={school.coverImageUrl}
            alt={school.coverImageAlt ?? ""}
            loading="eager"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
      )}

      <div className="p-6 sm:p-8">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="text-ink-muted hover:text-ink mb-4 text-sm"
          >
            {isAr ? "→ العودة إلى قائمة المعاهد" : "← Back to all schools"}
          </button>
        )}

        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-3xl">
            <MetaLine
              items={[
                cityName && (
                  <span className="text-ink font-medium">{cityName}</span>
                ),
                countryName,
                school.yearFounded &&
                  (isAr
                    ? `تأسس عام ${school.yearFounded}`
                    : `Established ${school.yearFounded}`),
              ]}
            />

            <h1 className="text-ink mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {school.name}
            </h1>

            {school.summary && (
              <p className="text-ink mt-2 text-base leading-relaxed">
                {school.summary}
              </p>
            )}

            {school.description && (
              <p className="text-ink-muted mt-4 text-sm leading-relaxed">
                {school.description}
              </p>
            )}

            {school.websiteUrl && (
              <a
                href={school.websiteUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="text-primary mt-4 inline-block text-sm hover:underline"
              >
                {isAr ? "زيارة الموقع الرسمي ↗" : "Visit official website ↗"}
              </a>
            )}

            {school.accreditations.length > 0 && (
              <div className="border-border-subtle mt-6 border-t pt-4">
                <h2 className="text-ink text-sm font-semibold">
                  {isAr
                    ? "اعتمادات يذكرها المعهد عن نفسه"
                    : "Accreditations reported by the school"}
                </h2>
                <p className="text-ink-muted mt-1 text-sm">
                  {isAr
                    ? "هذه بيانات ذكرها المعهد ولم يتحقق منها الموقع."
                    : "Self-reported by the institution; not independently verified."}
                </p>
                <AccreditationLine
                  accreditations={school.accreditations}
                  className="mt-2"
                />
              </div>
            )}
          </div>

          <div className="border-border-subtle bg-surface-muted rounded-token-lg shrink-0 border p-5 md:min-w-[220px]">
            <span className="text-ink-muted block text-sm">
              {isAr ? "الرسوم تبدأ من" : "Tuition from"}
            </span>
            <p className="text-ink mt-1 text-xl font-bold tabular-nums">
              {formatMoney(
                lowestCourse?.priceAmountMinor,
                lowestCourse?.priceCurrency,
                locale,
              )}
            </p>
            <span className="text-ink-muted mt-2 block text-sm">
              {isAr
                ? `${school.courses.length} دورة متاحة`
                : `${school.courses.length} ${school.courses.length === 1 ? "course" : "courses"} available`}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
