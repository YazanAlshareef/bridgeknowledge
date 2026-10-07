"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useSyncExternalStore, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { Locale } from "@/lib/locale";
import type { CountryOption } from "@/server/services/destinations.types";

import { FilterForm, ResetLink } from "./FilterForm";
import { navigateResults } from "./results-transition";
import { DISCOVERY_COPY } from "./search-copy";
import {
  buildSearchQuery,
  countActiveFilters,
  type FieldErrors,
  type FilterValues,
} from "./search-filters";

export interface FilterPanelProps {
  values: FilterValues;
  priceBoxes: { min: string; max: string };
  errors: FieldErrors;
  countries: readonly CountryOption[];
  currencies: readonly string[];
  courseTypes: readonly string[];
  locale: Locale;
}

/**
 * The filters, in the two places they live.
 *
 * From `lg` up: a sticky sidebar holding the form, with Apply and Reset.
 * Under `lg`: a "Filters (n)" button that opens the same form in a bottom
 * sheet whose sticky footer holds "Show results". `n` is the number of
 * filters on. Both forms are real GET forms; each is rebuilt from the address
 * whenever it changes (the key), and the sheet's from the address each time
 * it opens, so a draft that was never applied does not linger.
 *
 * Without JavaScript the sheet cannot open, so a `noscript` rule shows the
 * sidebar form on every screen instead.
 *
 * The sheet stays open while the navigation runs (the button shows it is
 * busy) and closes when the new results have arrived.
 */
export function FilterPanel({
  values,
  priceBoxes,
  errors,
  countries,
  currencies,
  courseTypes,
  locale,
}: FilterPanelProps) {
  const copy = DISCOVERY_COPY[locale];
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [openCount, setOpenCount] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const ids = useId();
  // False until the page is interactive. Exposed as `data-hydrated` so a test
  // (or a script) can tell that a selection made now will not be reset by
  // hydration; nothing else reads it.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  // Closes once the navigation it started has finished. Adjusted during
  // render rather than in an effect, so no frame shows a finished search
  // under an open sheet.
  if (waiting && !pending) {
    setWaiting(false);
    setOpen(false);
  }

  function apply(href: string) {
    // The Apply button is aria-disabled while busy, not disabled (so focus
    // stays on it); a second press from the keyboard must not navigate twice.
    if (pending) return;
    setWaiting(true);
    const push = () =>
      startTransition(() => {
        router.push(href);
      });
    // From the sidebar the results cross-fade. From the sheet they do not:
    // the sheet closing is the motion there, and two at once is noise.
    if (open) push();
    else navigateResults(href, push);
  }

  function openSheet() {
    setOpenCount((count) => count + 1);
    setOpen(true);
  }

  const active = countActiveFilters(values);
  // Rebuilds a form from the address whenever the search it describes changes.
  const signature = `${buildSearchQuery(values)}|${priceBoxes.min}|${priceBoxes.max}`;
  const sheetFormId = `${ids}-sheet`;
  const desktopFormId = `${ids}-desktop`;

  const shared = {
    values,
    priceBoxes,
    serverErrors: errors,
    countries,
    currencies,
    courseTypes,
    locale,
    onApply: apply,
  };

  const actions = (formId: string, label: string, onReset?: () => void) => (
    <div className="flex items-center gap-3">
      <Button type="submit" form={formId} loading={pending} className="flex-1">
        {label}
      </Button>
      <ResetLink label={copy.panel.reset} onReset={onReset} />
    </div>
  );

  return (
    <aside
      aria-label={copy.panel.title}
      data-hydrated={hydrated}
      className="lg:sticky lg:top-24 lg:self-start"
    >
      <noscript>
        <style>{`.bk-filters-desktop{display:block!important}.bk-filters-mobile{display:none!important}`}</style>
      </noscript>

      <div className="bk-filters-mobile lg:hidden">
        <Button
          type="button"
          variant="secondary"
          iconStart="sliders-horizontal"
          onClick={openSheet}
          aria-haspopup="dialog"
          className="w-full sm:w-auto"
        >
          {copy.panel.filtersButton(active)}
        </Button>
      </div>

      <div className="bk-filters-desktop border-line bg-surface rounded-card hidden flex-col overflow-hidden border lg:flex lg:max-h-[calc(100dvh-8rem)]">
        <h2 className="text-h3 shrink-0 px-5 pt-5 font-semibold rtl:tracking-normal">
          {copy.panel.title}
        </h2>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <FilterForm
            key={`desktop-${signature}`}
            formId={desktopFormId}
            {...shared}
          />
        </div>
        <div className="border-line shrink-0 border-t px-5 py-4">
          {actions(desktopFormId, copy.panel.apply)}
        </div>
      </div>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={copy.panel.title}
        locale={locale}
        footer={actions(sheetFormId, copy.panel.showResults, () =>
          setOpen(false),
        )}
      >
        <FilterForm
          key={`sheet-${signature}-${openCount}`}
          formId={sheetFormId}
          {...shared}
        />
      </Sheet>
    </aside>
  );
}
