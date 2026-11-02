import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

import { ERROR_CLASS, HINT_CLASS, LABEL_CLASS } from "./field";
import { Icon } from "./icon";

/**
 * The label / control / hint / error frame shared by Input, Textarea and
 * Select, so every text field in the product wires its accessibility the same
 * way.
 *
 * `useId` is safe in a server component (React 19), which is why the field
 * components need no "use client" and take `id` only as an override.
 */

export function fieldIds(id: string) {
  return { hint: `${id}-hint`, error: `${id}-error` };
}

/**
 * The attributes that tie a control to its hint and error text. `extra` is a
 * caller's own `aria-describedby`: it is appended, not substituted, so passing
 * one never silently disconnects the hint or the error.
 */
export function fieldAria(
  id: string,
  hint?: string,
  error?: string,
  extra?: string,
) {
  const ids = fieldIds(id);
  const describedBy =
    [hint && ids.hint, error && ids.error, extra?.trim()]
      .filter(Boolean)
      .join(" ") || undefined;
  return {
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": describedBy,
  };
}

export function FormField({
  id,
  label,
  optional,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  /**
   * The localised word "optional" (`FORM_COPY[locale].optional`). Present, it is
   * shown after the label, inside it, so it is part of the field's name; absent,
   * the field is required (D-0058).
   */
  optional?: string;
  hint?: string;
  error?: string;
  className?: string;
  /** The control, already carrying `id` and `fieldAria(...)`. */
  children: ReactNode;
}) {
  const ids = fieldIds(id);
  return (
    <div className={cn("w-full", className)}>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
        {optional && (
          <span className="text-ink-muted font-normal"> ({optional})</span>
        )}
      </label>
      {children}
      {hint && (
        <span id={ids.hint} className={HINT_CLASS}>
          {hint}
        </span>
      )}
      {error && (
        <p id={ids.error} className={ERROR_CLASS}>
          <Icon name="alert-triangle" size={16} className="mt-0.5" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
