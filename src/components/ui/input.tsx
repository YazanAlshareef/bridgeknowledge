import { useId, type ComponentPropsWithoutRef, type ReactNode } from "react";

import { cn } from "@/lib/cn";

import { FIELD_BASE_CLASS } from "./field";
import { fieldAria, FormField } from "./form-field";

/**
 * A labelled text input. `error` sets `aria-invalid` and is announced with
 * the field through `aria-describedby`, as is `hint`.
 */
export function Input({
  label,
  optional,
  hint,
  error,
  invalid,
  adornment,
  id: idProp,
  className,
  wrapperClassName,
  "aria-describedby": describedByProp,
  ...rest
}: Omit<ComponentPropsWithoutRef<"input">, "aria-invalid"> & {
  label: string;
  /** The localised "optional"; omit for a required field (D-0058). */
  optional?: string;
  hint?: string;
  error?: string;
  /**
   * The field is wrong but its message is shown elsewhere (an alert beside it,
   * named in `aria-describedby`), so there is no `error` text to attach.
   */
  invalid?: boolean;
  wrapperClassName?: string;
  /**
   * A control drawn inside the field at its logical end (the show-password
   * button). The field reserves room for it with end padding. `null` reserves
   * the room and draws nothing yet, so a control that arrives after hydration
   * does not remount the input (and lose what was typed) or move its text;
   * `undefined` is a plain field.
   */
  adornment?: ReactNode;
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
      {adornment !== undefined ? (
        <div className="relative">
          <input
            id={id}
            className={cn(
              FIELD_BASE_CLASS,
              "h-11 w-full ps-3.5 pe-28",
              className,
            )}
            {...fieldAria(id, hint, error, describedByProp)}
            {...(invalid && !error ? { "aria-invalid": true } : {})}
            {...rest}
          />
          {adornment}
        </div>
      ) : (
        <input
          id={id}
          className={cn(FIELD_BASE_CLASS, "h-11 w-full px-3.5", className)}
          {...fieldAria(id, hint, error, describedByProp)}
          {...(invalid && !error ? { "aria-invalid": true } : {})}
          {...rest}
        />
      )}
    </FormField>
  );
}
