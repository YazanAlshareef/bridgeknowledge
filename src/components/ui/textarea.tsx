import { useId, type ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/cn";

import { FIELD_BASE_CLASS } from "./field";
import { fieldAria, FormField } from "./form-field";

/** A labelled multi-line field. Same contract as `Input`. */
export function Textarea({
  label,
  optional,
  hint,
  error,
  id: idProp,
  className,
  wrapperClassName,
  "aria-describedby": describedByProp,
  rows = 4,
  ...rest
}: Omit<ComponentPropsWithoutRef<"textarea">, "aria-invalid"> & {
  label: string;
  /** The localised "optional"; omit for a required field (D-0058). */
  optional?: string;
  hint?: string;
  error?: string;
  wrapperClassName?: string;
}) {
  const generated = useId();
  const id = idProp ?? generated;
  return (
    <FormField
      id={id}
      label={label}
      optional={optional}
      hint={hint}
      error={error}
      className={wrapperClassName}
    >
      <textarea
        id={id}
        rows={rows}
        // Free text is Arabic or English, often both: each line follows its
        // own first letter, and the caller may still set a direction.
        dir="auto"
        className={cn(FIELD_BASE_CLASS, "w-full px-3 py-2", className)}
        {...fieldAria(id, hint, error, describedByProp)}
        {...rest}
      />
    </FormField>
  );
}
