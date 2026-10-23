import { RemovableChip } from "@/components/ui/filter-chip";
import { TextLink } from "@/components/ui/text-link";
import type { Locale } from "@/lib/locale";
import { localizedHref } from "@/lib/locale-path";

import { DISCOVERY_COPY } from "./search-copy";
import type { ActiveFilter } from "./search-filters";

/**
 * The filters that are on, as chips above the results. Each chip is a real
 * link to the same search without it (back on page 1), so removing a filter
 * works without JavaScript and in a new tab. "Clear all" appears from two
 * filters up; one chip is its own way out.
 */
export function ActiveFilters({
  filters,
  locale,
}: {
  filters: readonly ActiveFilter[];
  locale: Locale;
}) {
  if (filters.length === 0) return null;
  const copy = DISCOVERY_COPY[locale].chips;

  return (
    <ul aria-label={copy.label} className="flex flex-wrap items-center gap-2">
      {filters.map((filter) => (
        <li key={filter.key}>
          <RemovableChip
            label={filter.label}
            isolate={filter.isolate}
            locale={locale}
            href={localizedHref(filter.href, locale)}
          />
        </li>
      ))}
      {filters.length > 1 && (
        <li>
          <TextLink
            href={localizedHref("/schools", locale)}
            className="inline-flex min-h-9 items-center px-2 text-sm font-medium pointer-coarse:min-h-11"
          >
            {copy.clearAll}
          </TextLink>
        </li>
      )}
    </ul>
  );
}
