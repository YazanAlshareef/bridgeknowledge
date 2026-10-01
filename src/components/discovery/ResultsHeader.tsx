import type { Locale } from "@/lib/locale";

import { DISCOVERY_COPY } from "./search-copy";
import { isPriceSort, type FilterValues } from "./search-filters";
import { SortControl } from "./SortControl";

/**
 * Above the results: the TRUE number of schools the search matches (not the
 * number on this page), which part of them is showing, and the sort order.
 *
 * The announcement of a changed count is the page's one persistent live
 * region (page.tsx), not this heading: this block is replaced by the empty
 * and error states, and a status role that mounts and unmounts per state is
 * not reliably announced. A price sort says
 * which currency it is using and that nothing is converted: choosing one
 * narrows the list to schools that price in it, and the page must not look as
 * if schools were lost.
 */
export function ResultsHeader({
  total,
  page,
  pageSize,
  values,
  locale,
}: {
  total: number;
  page: number;
  pageSize: number;
  values: FilterValues;
  locale: Locale;
}) {
  const copy = DISCOVERY_COPY[locale].results;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-h3 font-semibold tabular-nums rtl:tracking-normal">
            {copy.count(total)}
          </h2>
          {/* Only when there is more than one page: "Showing 1-5" under
              "5 schools" says nothing. */}
          {total > pageSize && (
            <p className="text-ink-muted text-sm tabular-nums">
              {copy.range(from, to)}
            </p>
          )}
        </div>
        <SortControl values={values} locale={locale} />
      </div>
      {isPriceSort(values.sort) && values.currency && (
        <p className="text-ink-muted mt-3 text-sm">
          {copy.priceSortNote(values.currency.toUpperCase())}
        </p>
      )}
    </div>
  );
}
