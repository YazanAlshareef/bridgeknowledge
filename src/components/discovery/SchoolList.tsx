import { direction, type Locale } from "@/lib/locale";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { SchoolCard } from "./SchoolCard";

export interface SchoolListProps {
  schools: SchoolSearchResult[];
  locale?: Locale;
  onSelectSchool?: (slug: string) => void;
  onCompareToggle?: (school: SchoolSearchResult) => void;
  comparedSlugs?: string[];
}

/**
 * A responsive grid of {@link SchoolCard}. Presentational only — it does not
 * fetch, paginate or filter; the caller decides what subset of schools to pass.
 */
export function SchoolList({
  schools,
  locale = "en",
  onSelectSchool,
  onCompareToggle,
  comparedSlugs = [],
}: SchoolListProps) {
  const isAr = locale === "ar";

  return (
    <div dir={direction(locale)} lang={locale} className="w-full min-w-0">
      <p className="text-ink-muted mb-4 text-sm">
        <span className="text-ink font-semibold tabular-nums">
          {schools.length}
        </span>{" "}
        {isAr ? "معهد معروض" : schools.length === 1 ? "school" : "schools"}
      </p>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {schools.map((school) => (
          <SchoolCard
            key={school.id}
            school={school}
            locale={locale}
            onSelect={onSelectSchool}
            onCompareToggle={onCompareToggle}
            isCompared={comparedSlugs.includes(school.slug)}
          />
        ))}
      </div>
    </div>
  );
}
