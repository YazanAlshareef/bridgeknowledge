"use client";

import { useRef, useState, type FormEvent } from "react";

import { budgetToMinorUnits } from "@/components/home/finder-url";
import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import { DISCOVERY_COPY } from "@/components/discovery/search-copy";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { ErrorSummary } from "@/components/ui/error-summary";
import { FORM_COPY } from "@/components/ui/form-copy";
import { FormNote } from "@/components/ui/form-note";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import { CEFR_LEVELS } from "@/server/domain/enums";
import type { AdvisorResult } from "@/server/services/sales-advisor.service";
import type { CountryOption } from "@/server/services/destinations.types";

import { ADVISOR_COPY } from "./advisor-copy";
import { AdvisorResultView } from "./AdvisorResultView";

type Failure = "validation" | "rate" | "generic";

/**
 * The advisor's questions. It posts to the same public endpoint a phone app
 * would use (`POST /api/v1/advisor`), and shows exactly what came back. The
 * free-text box is read by the server only to notice that a person is needed.
 */
export function AdvisorForm({
  countries,
  currencies,
  courseTypes,
  locale,
  signedIn,
}: {
  countries: readonly CountryOption[];
  currencies: readonly string[];
  courseTypes: readonly string[];
  locale: Locale;
  signedIn: boolean;
}) {
  const copy = ADVISOR_COPY[locale];
  const f = copy.form;
  const levelNames = DISCOVERY_COPY[locale].levelNames;
  const ui = FORM_COPY[locale];
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<{ country?: string; budget?: string }>(
    {},
  );
  // Raised on every refused submit, so the summary takes focus each time.
  const [summaryKey, setSummaryKey] = useState(0);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [result, setResult] = useState<AdvisorResult | null>(null);
  const [goals, setGoals] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);

  // The language switch refreshes in place, so this state survives it. What
  // the server wrote or the form validated is in the old language: drop it and
  // keep what the visitor typed.
  const [shownLocale, setShownLocale] = useState(locale);
  if (shownLocale !== locale) {
    setShownLocale(locale);
    setErrors({});
    setFailure(null);
    setResult(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = Object.fromEntries(
      new FormData(event.currentTarget),
    ) as Record<string, string>;
    const next: typeof errors = {};
    if (!data.country) next.country = f.needCountry;
    const budgetText = (data.budget ?? "").trim();
    const currency = data.currency ?? "";
    const budget =
      budgetText || currency ? budgetToMinorUnits(budgetText, currency) : null;
    if ((budgetText || currency) && budget === null) next.budget = f.badBudget;
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setSummaryKey((n) => n + 1);
      return;
    }

    const body = {
      locale,
      country: data.country,
      ...(data.courseType ? { courseType: data.courseType } : {}),
      ...(data.level ? { level: data.level } : {}),
      ...(budget !== null
        ? { budget: { amountMinor: budget, currency, unit: "per_week" } }
        : {}),
      ...(data.weeks ? { durationWeeks: Number(data.weeks) } : {}),
      ...(data.age ? { age: Number(data.age) } : {}),
      ...(data.start ? { startMonth: data.start } : {}),
      ...(data.goals?.trim() ? { goals: data.goals.trim() } : {}),
    };

    setPending(true);
    setFailure(null);
    try {
      const response = await fetch("/api/v1/advisor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setResult(null);
        setFailure(
          response.status === 429
            ? "rate"
            : response.status === 422
              ? "validation"
              : "generic",
        );
        return;
      }
      const parsed = (await response.json()) as { data: AdvisorResult };
      setResult(parsed.data);
      setGoals(data.goals?.trim() ?? "");
      // Move to the answer: it appears below the form, off screen on a phone.
      setTimeout(() => resultRef.current?.focus(), 0);
    } catch {
      setResult(null);
      setFailure("generic");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <form
        onSubmit={submit}
        noValidate
        className="border-line bg-surface rounded-card mt-8 grid gap-5 border p-5 sm:grid-cols-2"
      >
        <ErrorSummary
          className="sm:col-span-2"
          title={ui.summaryTitle}
          errors={[
            ...(errors.country
              ? [{ id: "advisor-country", message: errors.country }]
              : []),
            ...(errors.budget
              ? [{ id: "advisor-budget", message: errors.budget }]
              : []),
          ]}
          focusKey={summaryKey}
        />
        <FormNote locale={locale} className="sm:col-span-2" />
        <Select
          id="advisor-country"
          label={f.country}
          name="country"
          required
          // The country to study in, not the visitor's own: nothing to fill in.
          autoComplete="off"
          defaultValue=""
          error={errors.country}
          wrapperClassName="sm:col-span-2"
        >
          <option value="">{f.anyCountry}</option>
          {countries.map((country) => (
            <option key={country.code} value={country.code}>
              {locale === "ar"
                ? (country.nameAr ?? country.nameEn)
                : country.nameEn}
            </option>
          ))}
        </Select>
        <Select
          label={f.courseType}
          optional={ui.optional}
          name="courseType"
          autoComplete="off"
          defaultValue=""
        >
          <option value="">{f.anyCourse}</option>
          {courseTypes.map((type) => (
            <option key={type} value={type}>
              {courseTypeLabel(type, locale === "ar")}
            </option>
          ))}
        </Select>
        <Select
          label={f.level}
          optional={ui.optional}
          name="level"
          autoComplete="off"
          defaultValue=""
        >
          <option value="">{f.anyLevel}</option>
          {CEFR_LEVELS.map((level) => (
            <option key={level} value={level}>
              {levelNames[level] ?? level}
            </option>
          ))}
        </Select>
        <Input
          id="advisor-budget"
          label={f.budget}
          optional={ui.optional}
          hint={f.budgetHint}
          name="budget"
          dir="auto"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
          error={errors.budget}
        />
        <Select
          label={f.currency}
          optional={ui.optional}
          name="currency"
          autoComplete="off"
          defaultValue=""
        >
          <option value="">{f.anyCurrency}</option>
          {currencies.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </Select>
        <Input
          label={f.weeks}
          optional={ui.optional}
          hint={f.weeksHint}
          name="weeks"
          dir="auto"
          type="number"
          min={1}
          max={104}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
        />
        <Input
          label={f.age}
          optional={ui.optional}
          hint={f.ageHint}
          name="age"
          dir="auto"
          type="number"
          min={4}
          max={100}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
        />
        <Input
          label={f.start}
          optional={ui.optional}
          hint={f.startHint}
          name="start"
          dir="auto"
          type="month"
          autoComplete="off"
          enterKeyHint="next"
          wrapperClassName="sm:col-span-2"
        />
        <Textarea
          label={f.goals}
          optional={ui.optional}
          hint={f.goalsHint}
          name="goals"
          maxLength={500}
          rows={3}
          wrapperClassName="sm:col-span-2"
        />
        <div className="sm:col-span-2">
          <Button type="submit" loading={pending}>
            {pending ? f.submitting : f.submit}
          </Button>
        </div>
      </form>

      <div
        ref={resultRef}
        tabIndex={-1}
        className="outline-none"
        aria-live="polite"
      >
        {failure && (
          <ErrorState
            className="mt-8"
            locale={locale}
            title={copy.results.errors[failure]}
          />
        )}
        {result && (
          <AdvisorResultView
            result={result}
            locale={locale}
            handoff={{ message: goals, signedIn }}
          />
        )}
      </div>
    </>
  );
}
