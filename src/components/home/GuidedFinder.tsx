"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FormEvent,
} from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Stepper, type Step } from "@/components/ui/stepper";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { FINDER_COPY } from "./finder-copy";
import {
  EMPTY_ANSWERS,
  LENGTH_CHOICES,
  budgetToMinorUnits,
  buildFinderUrl,
  defaultCurrency,
  finderStepKeys,
  type FinderAnswers,
  type FinderStepKey,
  type LengthChoice,
} from "./finder-url";
import { localizedHref } from "@/lib/locale-path";

export interface FinderOption {
  value: string;
  label: string;
}

/** A destination choice, with the currencies its schools bill in. */
export interface FinderCountry extends FinderOption {
  currencies: readonly string[];
}

/** Is this a browser that has hydrated? False on the server and on first paint. */
const subscribe = () => () => {};
const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

/**
 * The names the first question's radios carry are the search API's own
 * parameter names. Before hydration (and with JavaScript off) the finder is a
 * plain GET form to `/schools`, and this is what makes that form mean
 * something: the first question still filters. After hydration the same names
 * are simply used as radio group names.
 */
const RADIO_NAME: Record<FinderStepKey, string> = {
  goal: "courseType",
  destination: "country",
  budget: "budget",
  length: "length",
};

/**
 * One question's choices, as a group of radio tiles.
 *
 * Native radios, visually hidden, so arrow keys, the group's single tab stop
 * and the accessible name all come from the browser. The chosen tile is shown
 * by a heavier border, a tinted fill AND a tick, never by colour alone. The
 * tile's border is `control-border` (3:1 against the card), because it is the
 * only thing that says "this is pressable".
 */
function ChoiceGroup({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: readonly FinderOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-h3 mb-4 font-semibold text-balance rtl:tracking-normal">
        {legend}
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <label key={option.value} className="relative flex">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span className="border-control-border bg-surface text-ink rounded-control hover:border-ink peer-checked:border-accent peer-checked:bg-accent-subtle peer-focus-visible:outline-focus flex min-h-11 w-full items-center border py-2.5 ps-4 pe-11 text-base peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
              {option.label}
            </span>
            <Icon
              name="check"
              size={18}
              className="text-accent pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 opacity-0 peer-checked:opacity-100"
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The guided finder: a few short questions that end in a link to `/schools`.
 *
 * It only ever builds a search URL (see `buildFinderUrl`); it does not rank,
 * recommend or save anything, and no answer leaves the browser until the
 * person submits. One question is on screen at a time, inline.
 *
 * Progressive enhancement, and no layout jump: the server renders the FIRST
 * question as real markup inside a real `<form action="/schools" method="get">`
 * whose radios carry the API's parameter names. With JavaScript off, or before
 * it arrives, that form works as it is ("Show my schools" submits a GET).
 * Hydration then makes it a stepper in the same box, so nothing moves; the
 * step area has a minimum height that fits the tallest question, so the
 * buttons under it do not move between questions either.
 *
 * The last action is a real submit button, so Enter in any field advances, and
 * on the last question opens the results. Every question can be skipped ("Not
 * sure yet"), and moving on puts focus in the next question's first control.
 *
 * The budget currency comes from the chosen destination (its schools' billing
 * currencies), or is chosen by the person when there is none: a budget in a
 * currency nobody in that country bills in would land on "No schools found".
 *
 * The options arrive already labelled and localised from the server, from the
 * live catalogue; a question with no options is left out.
 */
export function GuidedFinder({
  locale,
  courseTypes,
  countries,
  currencies,
}: {
  locale: Locale;
  courseTypes: readonly FinderOption[];
  countries: readonly FinderCountry[];
  currencies: readonly string[];
}) {
  const copy = FINDER_COPY[locale];
  const router = useRouter();
  const hydrated = useHydrated();

  const [answers, setAnswers] = useState<FinderAnswers>(EMPTY_ANSWERS);
  const [stepIndex, setStepIndex] = useState(0);
  // Budget problems are shown after the person leaves the field or presses
  // Next, not on every keystroke ("300." is only wrong once they stop).
  const [budgetTouched, setBudgetTouched] = useState(false);
  const stepRef = useRef<HTMLDivElement>(null);
  const focusAfterMove = useRef(false);

  const keys = finderStepKeys({
    courseTypes: courseTypes.length,
    countries: countries.length,
    currencies: currencies.length,
  });
  const labelOf: Record<FinderStepKey, string> = {
    goal: copy.stepLabels[0],
    destination: copy.stepLabels[1],
    budget: copy.stepLabels[2],
    length: copy.stepLabels[3],
  };
  const current = keys[stepIndex] ?? "length";
  const isLast = stepIndex === keys.length - 1;
  // Before hydration the only action that works is the native submit.
  const showFinish = !hydrated || isLast;

  const chosenCountry = countries.find((c) => c.value === answers.country);
  const currencyOptions = chosenCountry ? chosenCountry.currencies : currencies;

  const hasBudget = answers.budget.trim() !== "";
  const missingCurrency = hasBudget && answers.currency === "";
  const badAmount =
    hasBudget &&
    answers.currency !== "" &&
    budgetToMinorUnits(answers.budget, answers.currency) === null;
  const budgetOk = !missingCurrency && !badAmount;
  const url = buildFinderUrl(answers);

  // The step area's minimum height: the tallest question's option rows, so
  // moving between questions never moves the buttons below (phone: one option
  // per row; sm and up: two per row).
  const tallest = Math.max(
    courseTypes.length + 1,
    countries.length + 1,
    LENGTH_CHOICES.length,
  );
  const rows = { "--rows-m": tallest, "--rows-d": Math.ceil(tallest / 2) };

  useEffect(() => {
    if (!focusAfterMove.current) return;
    focusAfterMove.current = false;
    const target = stepRef.current?.querySelector<HTMLElement>(
      "input:checked, select, input:not([type=radio])",
    );
    target?.focus();
  }, [stepIndex]);

  const set = (patch: Partial<FinderAnswers>) =>
    setAnswers((prev) => ({ ...prev, ...patch }));

  const chooseCountry = (country: string) => {
    const match = countries.find((c) => c.value === country);
    // The budget currency follows the destination: its own, or none to choose.
    set({ country, currency: defaultCurrency(match?.currencies ?? []) });
  };

  const move = (to: number) => {
    focusAfterMove.current = true;
    setStepIndex(Math.min(Math.max(to, 0), keys.length - 1));
  };

  const next = () => {
    if (current === "budget" && !budgetOk) {
      setBudgetTouched(true);
      stepRef.current
        ?.querySelector<HTMLElement>(
          missingCurrency ? "select" : "input:not([type=radio])",
        )
        ?.focus();
      return;
    }
    move(stepIndex + 1);
  };

  const onSubmit = (event: FormEvent) => {
    // Before hydration this handler does not exist and the browser submits the
    // GET form itself; after it, the finder decides where to go.
    event.preventDefault();
    if (!isLast) return next();
    router.push(localizedHref(url, locale));
  };

  const steps: Step[] = keys.map((key, index) => ({
    label: labelOf[key],
    state:
      index < stepIndex ? "done" : index === stepIndex ? "current" : "upcoming",
  }));

  const notSure: FinderOption = { value: "", label: copy.notSure };

  return (
    <form
      action={localizedHref("/schools", locale)}
      method="get"
      onSubmit={onSubmit}
      aria-label={copy.title(keys.length)}
      className="border-line bg-surface rounded-panel border p-5 sm:p-8"
    >
      {/* Progress: the labelled Stepper from sm up, a short line on a phone
          (four stacked steps would take a third of the screen). Present but
          invisible until hydration, so it holds its height and nothing shifts
          when it is switched on; without JavaScript it stays hidden, because
          only the first question works there. */}
      <div
        className={cn("mb-6", !hydrated && "invisible")}
        aria-hidden={!hydrated || undefined}
      >
        <p className="text-ink-muted text-sm tabular-nums sm:hidden">
          {copy.progress(stepIndex + 1, keys.length)}
        </p>
        <div className="hidden sm:block">
          <Stepper steps={steps} locale={locale} />
        </div>
      </div>

      <div
        ref={stepRef}
        style={rows as CSSProperties}
        className="min-h-[max(21rem,calc(6rem_+_var(--rows-m)_*_3.25rem))] sm:min-h-[max(15rem,calc(6rem_+_var(--rows-d)_*_3.25rem))]"
      >
        {current === "goal" && (
          <ChoiceGroup
            name={RADIO_NAME.goal}
            legend={copy.goalQuestion}
            options={[notSure, ...courseTypes]}
            value={answers.courseType}
            onChange={(courseType) => set({ courseType })}
          />
        )}

        {current === "destination" && (
          <ChoiceGroup
            name={RADIO_NAME.destination}
            legend={copy.destinationQuestion}
            options={[notSure, ...countries]}
            value={answers.country}
            onChange={chooseCountry}
          />
        )}

        {current === "budget" && (
          <fieldset className="min-w-0">
            <legend className="text-h3 mb-4 font-semibold text-balance rtl:tracking-normal">
              {copy.budgetQuestion}
            </legend>
            <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <Select
                label={copy.currencyLabel}
                value={answers.currency}
                onChange={(event) => set({ currency: event.target.value })}
                error={
                  budgetTouched && missingCurrency
                    ? copy.currencyRequired
                    : undefined
                }
              >
                <option value="">{copy.currencyPlaceholder}</option>
                {currencyOptions.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
              <Input
                label={copy.budgetAmountLabel}
                hint={copy.budgetHint}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={answers.budget}
                onChange={(event) => set({ budget: event.target.value })}
                onBlur={() => setBudgetTouched(true)}
                error={
                  budgetTouched && badAmount ? copy.budgetError : undefined
                }
                // Digits read left to right in Arabic too.
                dir="ltr"
                className="text-start"
              />
            </div>
          </fieldset>
        )}

        {current === "length" && (
          <ChoiceGroup
            name={RADIO_NAME.length}
            legend={copy.lengthQuestion}
            options={LENGTH_CHOICES.map((choice) => ({
              value: choice,
              label: copy.lengths[choice],
            }))}
            value={answers.length}
            onChange={(length) => set({ length: length as LengthChoice })}
          />
        )}
      </div>

      <div className="border-line mt-6 flex items-center justify-between gap-3 border-t pt-5">
        {stepIndex > 0 ? (
          <Button
            type="button"
            variant="ghost"
            iconStart="arrow-left"
            onClick={() => move(stepIndex - 1)}
          >
            {copy.back}
          </Button>
        ) : (
          <span />
        )}

        {showFinish ? (
          <Button type="submit" iconEnd="arrow-right">
            {copy.finish}
          </Button>
        ) : (
          <Button type="submit" variant="secondary" iconEnd="arrow-right">
            {copy.next}
          </Button>
        )}
      </div>
    </form>
  );
}
