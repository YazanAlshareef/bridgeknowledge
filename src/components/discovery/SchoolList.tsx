import { direction, type Locale } from "@/lib/locale";
import type { SchoolSearchResult } from "@/server/services/school-search.types";

import { SchoolCard, type SchoolCardSave } from "./SchoolCard";
import { DISCOVERY_COPY } from "./search-copy";

export interface SchoolListProps {
  schools: SchoolSearchResult[];
  locale?: Locale;
  /**
   * The signed-in visitor's saved rows by school id, and where to return to
   * after signing in. Omit to draw no save hearts.
   */
  saving?: {
    signedIn: boolean;
    itemIdsBySchool: ReadonlyMap<string, readonly string[]>;
    returnTo: string;
  };
}

/**
 * The results as a list of cards, one per row. Presentational only: it does
 * not fetch, paginate or filter; the caller decides what to pass, and the
 * count above it is the caller's too (a page of results is not the total).
 */
export function SchoolList({
  schools,
  locale = "en",
  saving,
}: SchoolListProps) {
  const copy = DISCOVERY_COPY[locale];

  return (
    <ul
      dir={direction(locale)}
      lang={locale}
      aria-label={copy.results.label}
      className="grid w-full min-w-0 grid-cols-1 gap-4"
    >
      {schools.map((school, index) => {
        const itemIds = saving?.itemIdsBySchool.get(school.id) ?? [];
        const save: SchoolCardSave | undefined = saving && {
          signedIn: saving.signedIn,
          saved: itemIds.length > 0,
          itemIds,
          returnTo: saving.returnTo,
        };
        return (
          <li key={school.id} data-reveal className="min-w-0">
            <SchoolCard
              school={school}
              locale={locale}
              save={save}
              priority={index === 0}
            />
          </li>
        );
      })}
    </ul>
  );
}
