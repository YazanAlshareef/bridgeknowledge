"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";

import { Button, buttonClassName } from "@/components/ui/button";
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
  buildFinderUrl,
  isBudgetValid,
  type FinderAnswers,
  type LengthChoice,
} from "./finder-url";

export interface FinderOption {
  value: string;
  label: string;
}

type StepKey = "goal" | "destination" | "budget" | "length";

/** Is this a browser that has hydrated? False on the server and on first paint. */
const subscribe = () => () => {};
const useHydrated = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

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
  columns,
}: {
  name: string;
  legend: string;
  options: readonly FinderOption[];
  value: string;
  onChange: (value: string) => void;
  columns: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-h3 mb-4 font-semibold text-balance rtl:tracking-normal">
        {legend}
      </legend>
      <div className={cn("grid gap-2", columns)}>
        {options.map((option) => (
          <label key={option.value} className="relative flex cursor-pointer">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span className="border-control-border bg-surface text-ink rounded-control ease-standard hover:border-ink peer-checked:border-accent peer-checked:bg-accent-subtle peer-focus-visible:outline-focus flex min-h-11 w-full items-center border py-2.5 ps-4 pe-11 text-base transition-colors duration-120 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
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
 * The guided finder: four short questions that end in a link to `/schools`.
 *
 * It only ever builds a search URL (see `buildFinderUrl`); it does not rank,
 * recommend or save anything, and no answer leaves the browser until the
 * person follows the link. One question is on screen at a time, inline.
 *
 * Progressive enhancement: the questions need script, so before hydration (and
 * with JavaScript off) this renders nothing and the server section around it
 * shows a plain fallback plus the hero search, which works without script.
 *
 * Every question can be skipped ("Not sure yet"), so Next is always available
 * and the shortest path is four presses. Moving on puts focus in the next
 * question's first control, so a keyboard or screen-reader user lands in it,
 * and Enter anywhere advances (or, on the last question, opens the results).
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
  countries: readonly FinderOption[];
  currencies: readonly string[];
}) {
  const copy = FINDER_COPY[locale];
  const router = useRouter();
  const hydrated = useHydrated();
  const uid = useId();

  const [answers, setAnswers] = useState<FinderAnswers>({
    ...EMPTY_ANSWERS,
    currency: currencies[0] ?? "",
  });
  const [stepIndex, setStepIndex] = useState(0);
  const stepRef = useRef<HTMLDivElement>(null);
  const focusAfterMove = useRef(false);

  const keys: StepKey[] = [
    ...(courseTypes.length > 0 ? (["goal"] as const) : []),
    ...(countries.length > 0 ? (["destination"] as const) : []),
    ...(currencies.length > 0 ? (["budget"] as const) : []),
    "length",
  ];
  const labelOf: Record<StepKey, string> = {
    goal: copy.stepLabels[0],
    destination: copy.stepLabels[1],
    budget: copy.stepLabels[2],
    length: copy.stepLabels[3],
  };
  const current = keys[stepIndex] ?? "length";
  const isLast = stepIndex === keys.length - 1;

  const budgetOk = isBudgetValid(answers.budget, answers.currency);
  const url = buildFinderUrl(answers);

  useEffect(() => {
    if (!focusAfterMove.current) return;
    focusAfterMove.current = false;
    const target = stepRef.current?.querySelector<HTMLElement>(
      "input:checked, select, input:not([type=radio])",
    );
    target?.focus();
  }, [stepIndex]);

  if (!hydrated) return null;

  const set = (patch: Partial<FinderAnswers>) =>
    setAnswers((prev) => ({ ...prev, ...patch }));

  const move = (to: number) => {
    focusAfterMove.current = true;
    setStepIndex(Math.min(Math.max(to, 0), keys.length - 1));
  };

  const next = () => {
    if (current === "budget" && !budgetOk) {
      stepRef.current?.querySelector<HTMLElement>("input")?.focus();
      return;
    }
    move(stepIndex + 1);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isLast) return next();
    router.push(url);
  };

  const steps: Step[] = keys.map((key, index) => ({
    label: labelOf[key],
    state:
      index < stepIndex ? "done" : index === stepIndex ? "current" : "upcoming",
  }));

  const notSure: FinderOption = { value: "", label: copy.notSure };

  return (
    <form
      onSubmit={onSubmit}
      aria-label={copy.title}
      className="border-line bg-surface rounded-panel border p-5 sm:p-8"
    >
      {/* Progress: the labelled Stepper from sm up, a short line on a phone
          (four stacked steps would take a third of the screen). */}
      <div className="mb-6">
        <p className="text-ink-muted text-sm tabular-nums sm:hidden">
          {copy.progress(stepIndex + 1, keys.length)}
        </p>
        <div className="hidden sm:block">
          <Stepper steps={steps} locale={locale} />
        </div>
      </div>

      <div ref={stepRef} className="min-h-52">
        {current === "goal" && (
          <ChoiceGroup
            name={`${uid}-goal`}
            legend={copy.goalQuestion}
            options={[notSure, ...courseTypes]}
            value={answers.courseType}
            onChange={(courseType) => set({ courseType })}
            columns="sm:grid-cols-2"
          />
        )}

        {current === "destination" && (
          <ChoiceGroup
            name={`${uid}-destination`}
            legend={copy.destinationQuestion}
            options={[notSure, ...countries]}
            value={answers.country}
            onChange={(country) => set({ country })}
            columns="sm:grid-cols-2"
          />
        )}

        {current === "budget" && (
          <fieldset className="min-w-0">
            <legend className="text-h3 font-semibold text-balance rtl:tracking-normal">
              {copy.budgetQuestion}
            </legend>
            <p className="text-ink-muted mt-2 mb-4 text-sm">
              {copy.budgetHint}
            </p>
            <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
              <Select
                label={copy.currencyLabel}
                value={answers.currency}
                onChange={(event) => set({ currency: event.target.value })}
              >
                {currencies.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
              <Input
                label={copy.budgetAmountLabel}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={answers.budget}
                onChange={(event) => set({ budget: event.target.value })}
                error={budgetOk ? undefined : copy.budgetError}
                // Digits read left to right in Arabic too.
                dir="ltr"
                className="text-start"
              />
            </div>
          </fieldset>
        )}

        {current === "length" && (
          <ChoiceGroup
            name={`${uid}-length`}
            legend={copy.lengthQuestion}
            options={LENGTH_CHOICES.map((choice) => ({
              value: choice,
              label: copy.lengths[choice],
            }))}
            value={answers.length}
            onChange={(length) => set({ length: length as LengthChoice })}
            columns="grid-cols-1 sm:grid-cols-2"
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

        {isLast ? (
          <Link href={url} className={buttonClassName("primary")}>
            {copy.finish}
            <Icon name="arrow-right" size={18} />
          </Link>
        ) : (
          <Button type="submit" variant="secondary" iconEnd="arrow-right">
            {copy.next}
          </Button>
        )}
      </div>
    </form>
  );
}
