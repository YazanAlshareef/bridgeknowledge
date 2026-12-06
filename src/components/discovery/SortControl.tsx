"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Select } from "@/components/ui/select";
import type { Locale } from "@/lib/locale";

import { navigateResults } from "./results-transition";
import { DISCOVERY_COPY } from "./search-copy";
import {
  buildSearchHref,
  buildSearchQuery,
  withSort,
  WEEKLY_UNIT,
  type FilterValues,
  type SortOrder,
} from "./search-filters";

/**
 * The sort order, beside the results, as a form of its own so it is reachable
 * without opening the filters.
 *
 * With JavaScript, choosing an order navigates at once (and a price sort is
 * made per week, like the panel's). Without it, the form posts the current
 * search as hidden fields with the new order and a "Sort" button, so the
 * control still works.
 *
 * A price sort needs a currency (the API refuses one without), so those two
 * options are disabled until a currency is among the filters, and the reason
 * is said in text, under the control (its accessible description), because on
 * a phone the filters that hold the currency are behind a button.
 */
export function SortControl({
  values,
  locale,
}: {
  values: FilterValues;
  locale: Locale;
}) {
  const copy = DISCOVERY_COPY[locale];
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const needsCurrency = values.currency === "";
  const priceOption = (label: string, disabled: boolean) =>
    disabled ? `${label} (${copy.sortOptions.needsCurrency})` : label;

  const hidden = [...new URLSearchParams(buildSearchQuery(values, 1))].filter(
    ([key]) => key !== "sort",
  );
  // Without JavaScript the order is posted as it is, so the unit a price sort
  // is per has to travel with it: with a currency a price sort is possible,
  // and without the unit it would fall back to the lowest price over every
  // unit. The page drops it again when the order is not a price one.
  if (values.currency !== "" && !hidden.some(([key]) => key === "priceUnit")) {
    hidden.push(["priceUnit", WEEKLY_UNIT]);
  }

  return (
    <form
      method="get"
      action="/schools"
      aria-busy={pending || undefined}
      className="flex items-end gap-2"
      onSubmit={(event) => event.preventDefault()}
    >
      {hidden.map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <Select
        label={copy.results.sortLabel}
        name="sort"
        value={values.sort}
        hint={needsCurrency ? copy.results.sortNeedsCurrencyHint : undefined}
        wrapperClassName="max-w-64 min-w-48"
        onChange={(event) => {
          const next = event.target.value as SortOrder;
          const href = buildSearchHref(withSort(values, next));
          navigateResults(href, () =>
            startTransition(() => {
              router.push(href);
            }),
          );
        }}
      >
        <option value="name">{copy.sortOptions.name}</option>
        <option value="price_asc" disabled={needsCurrency}>
          {priceOption(copy.sortOptions.price_asc, needsCurrency)}
        </option>
        <option value="price_desc" disabled={needsCurrency}>
          {priceOption(copy.sortOptions.price_desc, needsCurrency)}
        </option>
      </Select>
      <noscript>
        <button
          type="submit"
          className="border-line-strong bg-surface text-ink rounded-control h-11 border px-4 text-sm font-medium"
        >
          {copy.results.sortApply}
        </button>
      </noscript>
    </form>
  );
}
