"use client";

import Link from "next/link";
import { useState, useSyncExternalStore, type FormEvent } from "react";

import { buttonClassName } from "@/components/ui/button";
import { ERROR_CLASS, HINT_CLASS, LABEL_CLASS } from "@/components/ui/field";
import { FilterChip } from "@/components/ui/filter-chip";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { RangeInputs } from "@/components/ui/range-inputs";
import { Select } from "@/components/ui/select";
import type { Locale } from "@/lib/locale";
import { localizedHref } from "@/lib/locale-path";
import { CEFR_LEVELS } from "@/server/domain/enums";
import type { CountryOption } from "@/server/services/destinations.types";

import { courseTypeLabel } from "./catalog-labels";
import { DISCOVERY_COPY, fieldErrorText } from "./search-copy";
import {
  buildSearchHref,
  filtersFromForm,
  hasFieldErrors,
  isPriceSort,
  type FieldErrors,
  type FilterValues,
  type SortOrder,
} from "./search-filters";

const noopSubscribe = () => () => {};

/**
 * False on the server and during hydration, true afterwards. Used to switch on
 * the one behaviour that needs a script (price boxes disabled until a currency
 * is chosen): without JavaScript they stay enabled and the server says what is
 * wrong, instead of a person being locked out of a field forever.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

export interface FilterFormProps {
  /** Unique per instance: the sheet's submit button names it with `form=`. */
  formId: string;
  values: FilterValues;
  /** The price boxes' text, in major units. */
  priceBoxes: { min: string; max: string };
  /** Mistakes the server found (a post that bypassed this form's checks). */
  serverErrors: FieldErrors;
  countries: readonly CountryOption[];
  currencies: readonly string[];
  courseTypes: readonly string[];
  locale: Locale;
  /** Called with the clean address once the form is valid. */
  onApply: (href: string) => void;
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className={ERROR_CLASS}>
      <Icon name="alert-triangle" size={16} className="mt-0.5" />
      <span>{message}</span>
    </p>
  );
}

/**
 * The filters, as a real `<form method="get" action="/schools">`.
 *
 * Without JavaScript it submits as it is: the page converts the major-unit
 * price boxes (`minPriceMajor`, `maxPriceMajor`) and redirects to the clean
 * address. With it, a submit is checked here, turned into the same clean
 * address and navigated to without a page load, so a mistake is shown beside
 * the field before anything is sent.
 *
 * Price is the field that bites: the API refuses a price bound or a price sort
 * without a currency, so the boxes stay disabled (with the reason in text)
 * until one is chosen, price sorts are disabled the same way, and clearing the
 * currency drops a price sort back to name.
 */
export function FilterForm({
  formId,
  values,
  priceBoxes,
  serverErrors,
  countries,
  currencies,
  courseTypes,
  locale,
  onApply,
}: FilterFormProps) {
  const copy = DISCOVERY_COPY[locale];
  const isAr = locale === "ar";
  const hydrated = useHydrated();

  const [country, setCountry] = useState(values.country.toLowerCase());
  const [city, setCity] = useState(values.city);
  const [courseType, setCourseType] = useState(values.courseType);
  const [currency, setCurrency] = useState(values.currency.toUpperCase());
  const [sort, setSort] = useState<SortOrder>(values.sort);
  const [errors, setErrors] = useState<FieldErrors>(serverErrors);
  const [priceTyped, setPriceTyped] = useState(
    priceBoxes.min !== "" || priceBoxes.max !== "",
  );

  const name = (en: string, ar: string | null) => (isAr ? (ar ?? en) : en);

  const selectedCountry = countries.find((c) => c.code === country);
  const cityCountries = selectedCountry ? [selectedCountry] : countries;
  const currencyChoices = [
    ...new Set([
      ...(selectedCountry ? selectedCountry.currencies : currencies),
      ...(currency ? [currency] : []),
    ]),
  ].sort();

  // The boxes mean nothing without a currency. Left enabled while a value is
  // already in them (a hand-written address), so it is not silently dropped.
  const priceDisabled = hydrated && currency === "" && !priceTyped;

  const priceErrorId = `${formId}-price-error`;
  const priceHintId = `${formId}-price-hint`;
  const durationErrorId = `${formId}-duration-error`;
  const courseTypeErrorId = `${formId}-course-type-error`;
  const text = (key: Parameters<typeof fieldErrorText>[1]) =>
    fieldErrorText(locale, key, currency);

  function changeCountry(next: string) {
    setCountry(next);
    const nextCountry = countries.find((c) => c.code === next);
    // A city belongs to one country: keep it only if it still does.
    if (
      city &&
      nextCountry &&
      !nextCountry.cities.some((option) => option.slug === city)
    ) {
      setCity("");
    }
  }

  function changeCurrency(next: string) {
    setCurrency(next);
    // A price sort (kept in a hidden field: the sort is chosen above the
    // results) cannot outlive its currency.
    if (next === "" && isPriceSort(sort)) setSort("name");
    setErrors((current) => ({
      ...current,
      price: undefined,
      sort: undefined,
      currency: undefined,
    }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data: Record<string, string> = {};
    for (const [key, value] of new FormData(form)) {
      // The first value wins, as on the server (`?city=a&city=b`).
      if (typeof value === "string" && !(key in data)) data[key] = value;
    }
    const result = filtersFromForm(data);
    if (hasFieldErrors(result.errors)) {
      setErrors(result.errors);
      // Move focus to the first field that needs attention.
      setTimeout(() => {
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      }, 0);
      return;
    }
    setErrors({});
    onApply(buildSearchHref(result.filters));
  }

  return (
    <form
      id={formId}
      method="get"
      action={localizedHref("/schools", locale)}
      onSubmit={submit}
      // Remembers that a price was typed, so the boxes are not disabled under
      // a value. Listening here keeps the boxes uncontrolled.
      onInput={(event) => {
        const target = event.target;
        if (
          target instanceof HTMLInputElement &&
          (target.name === "minPriceMajor" || target.name === "maxPriceMajor")
        ) {
          const form = event.currentTarget;
          setPriceTyped(
            ["minPriceMajor", "maxPriceMajor"].some((field) => {
              const input = form.elements.namedItem(field);
              return input instanceof HTMLInputElement && input.value !== "";
            }),
          );
        }
      }}
      noValidate
      className="flex flex-col gap-5"
    >
      {/* Names the unit for a plain post; the page drops it when there is
          no price to be per week. */}
      <input type="hidden" name="priceUnit" value="per_week" />
      {/* The sort is chosen above the results; Apply keeps it. */}
      <input type="hidden" name="sort" value={sort} />

      <Input
        label={copy.panel.name}
        name="name"
        type="text"
        defaultValue={values.name}
        autoComplete="off"
        enterKeyHint="search"
        // A school is found by its English name or an Arabic one.
        dir="auto"
      />

      <Select
        label={copy.panel.country}
        name="country"
        value={country}
        onChange={(event) => changeCountry(event.target.value)}
      >
        <option value="">{copy.panel.anyCountry}</option>
        {countries.map((option) => (
          <option key={option.code} value={option.code}>
            {name(option.nameEn, option.nameAr)}
          </option>
        ))}
      </Select>

      <Select
        label={copy.panel.city}
        name="city"
        value={city}
        onChange={(event) => setCity(event.target.value)}
      >
        <option value="">{copy.panel.anyCity}</option>
        {selectedCountry
          ? selectedCountry.cities.map((option) => (
              <option key={option.slug} value={option.slug}>
                {name(option.nameEn, option.nameAr)}
              </option>
            ))
          : cityCountries.map((group) => (
              <optgroup
                key={group.code}
                label={name(group.nameEn, group.nameAr)}
              >
                {group.cities.map((option) => (
                  <option key={option.slug} value={option.slug}>
                    {name(option.nameEn, option.nameAr)}
                  </option>
                ))}
              </optgroup>
            ))}
      </Select>

      {courseTypes.length > 0 && (
        <fieldset className="min-w-0">
          <legend className={LABEL_CLASS}>{copy.panel.courseType}</legend>
          {/* One course type at a time, so radios: a screen reader says "radio
              button, 2 of 4", arrow keys move the choice, and without
              JavaScript two cannot be ticked and one silently dropped. */}
          <div
            className="flex flex-wrap gap-2"
            aria-describedby={errors.courseType ? courseTypeErrorId : undefined}
          >
            {[
              { value: "", label: copy.panel.anyCourseType },
              ...courseTypes.map((type) => ({
                value: type,
                label: courseTypeLabel(type, isAr),
              })),
            ].map((option) => (
              <FilterChip
                key={option.value || "any"}
                type="radio"
                name="courseType"
                value={option.value}
                checked={courseType === option.value}
                onChange={() => {
                  setCourseType(option.value);
                  setErrors((current) => ({
                    ...current,
                    courseType: undefined,
                  }));
                }}
              >
                {option.label}
              </FilterChip>
            ))}
          </div>
          {errors.courseType && (
            <FieldError
              id={courseTypeErrorId}
              message={text(errors.courseType)}
            />
          )}
        </fieldset>
      )}

      <Select
        label={copy.panel.level}
        name="level"
        defaultValue={values.level}
        hint={copy.panel.levelHint}
        error={errors.level ? text(errors.level) : undefined}
      >
        <option value="">{copy.panel.anyLevel}</option>
        {CEFR_LEVELS.map((level) => (
          <option key={level} value={level}>
            {level} {copy.levelNames[level]}
          </option>
        ))}
      </Select>

      <Select
        label={copy.panel.currency}
        name="currency"
        value={currency}
        onChange={(event) => changeCurrency(event.target.value)}
        hint={copy.panel.currencyHint}
        error={errors.currency ? text(errors.currency) : undefined}
      >
        <option value="">{copy.panel.anyCurrency}</option>
        {currencyChoices.map((code) => (
          <option key={code} value={code}>
            {code}
          </option>
        ))}
      </Select>

      <div>
        <RangeInputs
          legend={copy.panel.priceLegend}
          locale={locale}
          minName="minPriceMajor"
          maxName="maxPriceMajor"
          defaultMin={priceBoxes.min}
          defaultMax={priceBoxes.max}
          prefix={currency || undefined}
          disabled={priceDisabled}
          invalid={Boolean(errors.price)}
          describedBy={errors.price ? priceErrorId : priceHintId}
          decimal
        />
        {errors.price ? (
          <FieldError id={priceErrorId} message={text(errors.price)} />
        ) : (
          <span id={priceHintId} className={HINT_CLASS}>
            {priceDisabled
              ? copy.panel.priceDisabledHint
              : copy.panel.priceHint}
          </span>
        )}
      </div>

      <div>
        <RangeInputs
          legend={copy.panel.durationLegend}
          locale={locale}
          minName="minDuration"
          maxName="maxDuration"
          defaultMin={values.minDuration}
          defaultMax={values.maxDuration}
          suffix={copy.panel.weeksSuffix}
          invalid={Boolean(errors.duration)}
          describedBy={errors.duration ? durationErrorId : undefined}
        />
        {errors.duration && (
          <FieldError id={durationErrorId} message={text(errors.duration)} />
        )}
      </div>
    </form>
  );
}

/** The Reset action: a real link to the bare results page. */
export function ResetLink({
  label,
  locale,
  onReset,
}: {
  label: string;
  locale: Locale;
  onReset?: () => void;
}) {
  return (
    <Link
      href={localizedHref("/schools", locale)}
      onClick={onReset}
      className={buttonClassName("ghost")}
    >
      {label}
    </Link>
  );
}
