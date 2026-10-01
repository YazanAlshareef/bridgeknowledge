import { useId } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { FIELD_BASE_CLASS, LABEL_CLASS } from "./field";

const COPY: Record<Locale, { min: string; max: string }> = {
  en: { min: "Min", max: "Max" },
  ar: { min: "الحد الأدنى", max: "الحد الأعلى" },
};

/**
 * Digits only, in any of the three sets an Arabic keyboard can produce:
 * Western (0-9), Arabic-Indic (U+0660 to U+0669) and Persian (U+06F0 to
 * U+06F9). A bare `[0-9]*` made the browser refuse "١٢٠" with a validation
 * bubble in English. Whatever reads the submitted value must run it through
 * `parseWholeNumber` (src/lib/numerals.ts) to get the number.
 */
const DIGITS_PATTERN = "[0-9٠-٩۰-۹]*";
const DECIMAL_PATTERN = "[0-9٠-٩۰-۹]*([.٫][0-9٠-٩۰-۹]*)?";

/**
 * A minimum and maximum, for a price or an age. It is a fieldset with a
 * legend, so the pair is announced as one question.
 *
 * The inputs are `type="text" inputMode="numeric"` rather than
 * `type="number"`: a number input shows spinner arrows nobody wants on a
 * price, silently rejects some typed characters, and its behaviour with
 * non-Latin digits differs by browser. `inputMode` still brings up the
 * numeric keypad and `pattern` validates on submit. The pattern accepts
 * Arabic-Indic and Persian digits; read the value with `parseWholeNumber`.
 *
 * The visible 44px box is a `<label>` for its own input, so the whole box (its
 * padding, and the prefix and suffix inside it) is the click and tap target,
 * not only the 24px input in the middle of it. The accessible name is still
 * just "Min" or "Max": the input names itself from the small label above the
 * box with `aria-labelledby`, which keeps "£" and "wks" out of it.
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
  decimal = false,
  disabled = false,
  invalid = false,
  describedBy,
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
  /**
   * Both boxes disabled (and so left out of a form post), for a range that
   * means nothing yet, such as a price before a currency is chosen. The field
   * dims; say why in text next to it (`describedBy`), not by colour.
   */
  disabled?: boolean;
  /**
   * Allow one decimal point (a price: "250.50"). The numeric keypad then has
   * a point, and the pattern allows `.` and the Arabic `٫`. Whatever reads
   * the value converts it with the currency's own exponent.
   */
  decimal?: boolean;
  /** Marks both boxes `aria-invalid` and draws the danger border. */
  invalid?: boolean;
  /** Id of the hint or error text that describes the pair. */
  describedBy?: string;
  className?: string;
}) {
  const id = useId();
  const copy = COPY[locale];

  const box = (
    kind: "min" | "max",
    name: string,
    defaultValue: string | number | undefined,
  ) => {
    const inputId = `${id}-${kind}`;
    const labelId = `${inputId}-label`;
    return (
      <div>
        <label
          id={labelId}
          htmlFor={inputId}
          className="text-ink-muted mb-1 block text-sm"
        >
          {copy[kind]}
        </label>
        <label
          htmlFor={inputId}
          className={cn(
            FIELD_BASE_CLASS,
            "focus-within:border-accent has-focus-visible:outline-focus flex h-11 cursor-text items-center gap-2 px-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
            invalid && "border-danger",
            disabled && "bg-surface-sunken cursor-not-allowed opacity-60",
          )}
        >
          {prefix && (
            <span className="text-ink-muted shrink-0 text-sm">{prefix}</span>
          )}
          <input
            id={inputId}
            name={name}
            type="text"
            inputMode={decimal ? "decimal" : "numeric"}
            pattern={decimal ? DECIMAL_PATTERN : DIGITS_PATTERN}
            aria-labelledby={labelId}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            disabled={disabled}
            defaultValue={defaultValue}
            className="text-ink min-w-0 flex-1 bg-transparent tabular-nums outline-none"
          />
          {suffix && (
            <span className="text-ink-muted shrink-0 text-sm">{suffix}</span>
          )}
        </label>
      </div>
    );
  };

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
