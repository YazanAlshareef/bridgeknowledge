import { arabicCount } from "@/lib/arabic-count";
import { cn } from "@/lib/cn";
import { direction, type Locale } from "@/lib/locale";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { AccreditationLine, MetaLine } from "./meta-line";
import { PriceList } from "./price-list";

export interface SchoolCardProps {
  school: SchoolSearchResult;
  locale?: Locale;
  /** Omit to render a plain link to /schools/[slug] instead of a callback. */
  onSelect?: (slug: string) => void;
  onCompareToggle?: (school: SchoolSearchResult) => void;
  isCompared?: boolean;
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
 * One school in a list or grid.
 *
 * Presentational only: it fetches nothing and owns no state. Every label is
 * bilingual and every horizontal offset uses logical properties (`ms`/`me`,
 * `text-start`) so the same markup lays out correctly in Arabic.
 */
export function SchoolCard({
  school,
  locale = "en",
  onSelect,
  onCompareToggle,
  isCompared = false,
  className,
}: SchoolCardProps) {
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
  const href = `/schools/${school.slug}`;

  return (
    <article
      dir={direction(locale)}
      lang={locale}
      // Hover shifts the border, not a shadow: `bridge-design` reserves
      // shadows for things that genuinely float (menus, dialogs), and a
      // static card that grows one on hover is decoration, not elevation.
      className={cn(
        "border-border-subtle bg-surface-raised hover:border-primary rounded-token-lg flex min-w-0 flex-col overflow-hidden border transition-colors",
        className,
      )}
    >
      {school.coverImageUrl && (
        /*
         * A plain <img>, not next/image. School photographs are third-party
         * URLs on hosts that are not known ahead of time, and next/image
         * would need `remotePatterns` wide enough to proxy arbitrary remote
         * hosts through this origin.
         *
         * The image is `absolute inset-0` inside an `aspect-[3/2]` wrapper
         * rather than sized directly, and that positioning is load-bearing,
         * not decorative: dropping HTML `width`/`height` attributes was not
         * enough on its own. Even unset, the browser still reads the loaded
         * resource's own intrinsic size (here, the placeholder SVG's own
         * `viewBox`, 1200×800) and a real school photo would carry the same
         * kind of native size. A flex or grid ancestor computing its own
         * automatic minimum size — which every ancestor up to the page body
         * does by default — uses that intrinsic size, not the rendered CSS
         * size, so a 1200px-wide image forced its entire containing column
         * wider than the viewport. That was invisible in a quick look and
         * only showed up as a horizontal scrollbar once this was actually
         * screenshotted at phone width. Taking the image out of normal flow
         * with `absolute` removes it from that calculation entirely — an
         * out-of-flow element contributes nothing to an ancestor's intrinsic
         * size — which no amount of `w-full` or `min-w-0` on an in-flow
         * image achieves.
         */
        <div className="bg-surface-muted relative aspect-[3/2] w-full overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={school.coverImageUrl}
            alt={school.coverImageAlt ?? ""}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </div>
      )}

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <MetaLine
            className="text-sm"
            items={[
              cityName && (
                <span className="text-ink font-medium">{cityName}</span>
              ),
              countryName,
              school.yearFounded &&
                (isAr
                  ? `تأسس عام ${school.yearFounded}`
                  : `Est. ${school.yearFounded}`),
            ]}
          />

          {onCompareToggle && (
            <label className="text-ink-muted hover:text-ink flex shrink-0 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isCompared}
                onChange={() => onCompareToggle(school)}
                className="border-border-subtle accent-primary h-4 w-4"
              />
              {/* Naming the school keeps every checkbox on the page distinct
                  when they are read out of context. */}
              <span className="sr-only">
                {isAr
                  ? `إضافة ${school.name} إلى المقارنة`
                  : `Compare ${school.name}`}
              </span>
              <span aria-hidden="true">{isAr ? "مقارنة" : "Compare"}</span>
            </label>
          )}
        </div>

        <h3 className="text-ink mt-2 text-lg leading-snug font-semibold tracking-tight">
          {onSelect ? (
            <button
              type="button"
              onClick={() => onSelect(school.slug)}
              className="hover:text-primary text-start"
            >
              <bdi>{school.name}</bdi>
            </button>
          ) : (
            <a href={href} className="hover:text-primary">
              <bdi>{school.name}</bdi>
            </a>
          )}
        </h3>

        {school.summary && (
          <p className="text-ink-muted mt-2 line-clamp-2 text-sm leading-relaxed">
            {/* Listings are written by the school, usually in English. <bdi>
                isolates that run inside an Arabic card, so its full stop
                stays at the end of the sentence instead of jumping to the
                front, while the card itself stays right-aligned. */}
            <bdi>{school.summary}</bdi>
          </p>
        )}

        {school.accreditations.length > 0 && (
          <div className="border-border-subtle mt-4 border-t pt-3">
            <h4 className="text-ink-muted text-sm">
              {isAr
                ? "اعتمادات يذكرها المعهد عن نفسه"
                : "Accreditations reported by the school"}
            </h4>
            <AccreditationLine
              accreditations={school.accreditations}
              className="mt-1"
            />
          </div>
        )}

        <div className="border-border-subtle mt-auto flex items-end justify-between gap-4 border-t pt-4">
          <div>
            <span className="text-ink-muted block text-sm">
              {isAr ? "تبدأ من" : "From"}
            </span>
            <PriceList prices={school.prices} locale={locale} />
            <span className="text-ink-muted block text-sm">
              {isAr
                ? arabicCount(school.activeCourseCount, {
                    one: "دورة واحدة",
                    two: "دورتان",
                    few: "دورات",
                    many: "دورة",
                    singular: "دورة",
                  })
                : `${school.activeCourseCount} ${school.activeCourseCount === 1 ? "course" : "courses"}`}
            </span>
          </div>

          {onSelect ? (
            <button
              type="button"
              onClick={() => onSelect(school.slug)}
              className={SECONDARY_ACTION}
            >
              {isAr ? "تفاصيل المعهد" : "View school"}
            </button>
          ) : (
            <a href={href} className={cn(SECONDARY_ACTION, "no-underline")}>
              {isAr ? "تفاصيل المعهد" : "View school"}
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Matches `Button variant="secondary"` but stays inline, so the anchor and the
 * button forms of the same action are visually identical. Kept here rather than
 * widening the shared Button to take an `as` prop for one caller.
 */
const SECONDARY_ACTION =
  "border-border-subtle bg-surface-raised text-ink hover:bg-surface-muted rounded-token inline-flex h-10 shrink-0 items-center justify-center border px-4 text-sm font-medium transition-colors";
