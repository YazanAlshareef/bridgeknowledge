"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import {
  EMPTY_FILTERS,
  SchoolFilterBar,
  type FilterValues,
} from "@/components/discovery";
import type { Locale } from "@/lib/locale";
import type { CountryOption } from "@/server/services/destinations.types";

export interface SearchControlsProps {
  values: FilterValues;
  destinations: CountryOption[];
  currencies: string[];
  courseTypes: readonly string[];
  locale?: Locale;
}

/**
 * Turns filter changes into a URL.
 *
 * The query string is the single source of truth for what is being searched,
 * which is what makes a filtered search linkable, shareable, bookmarkable and
 * survivable across a refresh — and makes the browser's back button step
 * through searches the way a visitor expects. The server component reads the
 * same parameters back, so there is no second copy of the filter state to
 * drift.
 */
export function SearchControls({
  values,
  destinations,
  currencies,
  courseTypes,
  locale = "en",
}: SearchControlsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  // Local state so typing feels immediate; the URL catches up after a pause.
  const [draft, setDraft] = useState(values);

  // When the URL changes from anywhere else — the back button, a link, a
  // reset — the controls follow it rather than fighting it.
  //
  // Adjusted DURING RENDER rather than in an effect. React re-runs this
  // component immediately with the new state and commits once; syncing props
  // to state in a `useEffect` instead would render the stale filters, commit
  // them, then render again, which is the cascading-render pattern
  // `react-hooks/set-state-in-effect` exists to catch.
  const [urlValues, setUrlValues] = useState(values);

  if (!sameFilters(values, urlValues)) {
    setUrlValues(values);
    setDraft(values);
  }

  // The URL is the source of truth, so "is there anything to push?" is just
  // "does the draft differ from the URL?". Comparing against the URL rather
  // than against a remembered last-push also means the effect self-cancels:
  // once the navigation lands, `values` arrives as the new URL, the draft
  // matches it, and nothing pushes again.
  useEffect(() => {
    if (sameFilters(draft, urlValues)) return;

    // Text input debounces; a keystroke should not be a navigation. Selects
    // land in the same window, which is short enough to read as instant.
    const timer = setTimeout(() => {
      startTransition(() => {
        const query = toQueryString(draft);
        router.push(query ? `${pathname}?${query}` : pathname, {
          scroll: false,
        });
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [draft, urlValues, pathname, router]);

  return (
    <div aria-busy={isPending}>
      <SchoolFilterBar
        values={draft}
        destinations={destinations}
        currencies={currencies}
        courseTypes={courseTypes}
        locale={locale}
        onChange={setDraft}
        onReset={() => setDraft(EMPTY_FILTERS)}
      />
    </div>
  );
}

function sameFilters(a: FilterValues, b: FilterValues): boolean {
  return (
    a.name === b.name &&
    a.country === b.country &&
    a.city === b.city &&
    a.courseType === b.courseType &&
    a.currency === b.currency &&
    a.sort === b.sort
  );
}

/**
 * Only non-default values reach the URL, so a plain `/schools` stays plain and
 * two routes to the same search produce the same link.
 */
function toQueryString(values: FilterValues): string {
  const query = new URLSearchParams();

  if (values.name.trim()) query.set("name", values.name.trim());
  if (values.country) query.set("country", values.country);
  if (values.city) query.set("city", values.city);
  if (values.courseType) query.set("courseType", values.courseType);
  if (values.currency) query.set("currency", values.currency);
  if (values.sort !== "name") query.set("sort", values.sort);

  return query.toString();
}
