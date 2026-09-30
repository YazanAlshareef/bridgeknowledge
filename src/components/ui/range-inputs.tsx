import { useId } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { FIELD_BASE_CLASS, LABEL_CLASS } from "./field";

const COPY: Record<Locale, { min: string; max: string }> = {
  en: { min: "Min", max: "Max" },
  ar: { min: "الحد الأدنى", max: "الحد الأعلى" },
};

/**
 * A minimum and maximum, for a price or an age. It is a fieldset with a
 * legend, so the pair is announced as one question.
 *
 * The inputs are `type="text" inputMode="numeric"` rather than
 * `type="number"`: a number input shows spinner arrows nobody wants on a
 * price, silently rejects some typed characters, and its behaviour with
 * non-Latin digits differs by browser. `inputMode` still brings up the
 * numeric keypad and `pattern` validates on submit.
 *
 * `prefix` and `suffix` are plain text drawn inside the field ("SAR", "yrs").
 * They are not part of the value; the server reads the number alone.
 */
export function RangeInputs({
  legend,
  locale,
  minName = "min",
  maxName = "max",
  defaultMin,
  defaultMax,
  prefix,
  suffix,
  className,
}: {
  legend: string;
  locale: Locale;
  minName?: string;
  maxName?: string;
  defaultMin?: string | number;
  defaultMax?: string | number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const id = useId();
  const copy = COPY[locale];

  const box = (
    kind: "min" | "max",
    name: string,
    defaultValue: string | number | undefined,
  ) => (
    <div>
      <label
        htmlFor={`${id}-${kind}`}
        className="text-ink-muted mb-1 block text-sm"
      >
        {copy[kind]}
      </label>
      <div
        className={cn(
          FIELD_BASE_CLASS,
          "focus-within:border-accent has-focus-visible:outline-accent flex h-11 items-center gap-2 px-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
        )}
      >
        {prefix && (
          <span className="text-ink-muted shrink-0 text-sm">{prefix}</span>
        )}
        <input
          id={`${id}-${kind}`}
          name={name}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          defaultValue={defaultValue}
          className="text-ink min-w-0 flex-1 bg-transparent tabular-nums outline-none"
        />
        {suffix && (
          <span className="text-ink-muted shrink-0 text-sm">{suffix}</span>
        )}
      </div>
    </div>
  );

  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className={LABEL_CLASS}>{legend}</legend>
      <div className="grid grid-cols-2 gap-3">
        {box("min", minName, defaultMin)}
        {box("max", maxName, defaultMax)}
      </div>
    </fieldset>
  );
}
