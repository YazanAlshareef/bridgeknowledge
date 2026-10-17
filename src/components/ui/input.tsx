import { useId, type ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/cn";

import { FIELD_BASE_CLASS } from "./field";
import { fieldAria, FormField } from "./form-field";

/**
 * A labelled text input. `error` sets `aria-invalid` and is announced with
 * the field through `aria-describedby`, as is `hint`.
 */
export function Input({
  label,
  hint,
  error,
  invalid,
  id: idProp,
  className,
  wrapperClassName,
  "aria-describedby": describedByProp,
  ...rest
}: Omit<ComponentPropsWithoutRef<"input">, "aria-invalid"> & {
  label: string;
  hint?: string;
  error?: string;
  /**
   * The field is wrong but its message is shown elsewhere (an alert beside it,
   * named in `aria-describedby`), so there is no `error` text to attach.
   */
  invalid?: boolean;
  wrapperClassName?: string;
}) {
  const generated = useId();
  const id = idProp ?? generated;
  return (
    <FormField
      id={id}
      label={label}
      hint={hint}
      error={error}
      className={wrapperClassName}
    >
      <input
        id={id}
        className={cn(FIELD_BASE_CLASS, "h-11 w-full px-3", className)}
        {...fieldAria(id, hint, error, describedByProp)}
        {...(invalid && !error ? { "aria-invalid": true } : {})}
        {...rest}
      />
    </FormField>
  );
}
