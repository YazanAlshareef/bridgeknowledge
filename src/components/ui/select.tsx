import { useId, type ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/cn";

import { FIELD_BASE_CLASS } from "./field";
import { fieldAria, FormField } from "./form-field";
import { Icon } from "./icon";

/**
 * A labelled native `<select>` (options are the children). The browser's own
 * arrow is removed with `appearance-none` and replaced by a chevron placed at
 * the logical end, so it sits on the correct side in Arabic; `pe-10` keeps
 * long option text from running under it. The native control is kept, so the
 * mobile picker and keyboard behaviour come for free.
 */
export function Select({
  label,
  optional,
  hint,
  error,
  id: idProp,
  className,
  wrapperClassName,
  "aria-describedby": describedByProp,
  children,
  ...rest
}: Omit<ComponentPropsWithoutRef<"select">, "aria-invalid"> & {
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
      <div className="relative">
        <select
          id={id}
          className={cn(
            FIELD_BASE_CLASS,
            "h-11 w-full appearance-none ps-3 pe-10",
            className,
          )}
          {...fieldAria(id, hint, error, describedByProp)}
          {...rest}
        >
          {children}
        </select>
        <Icon
          name="chevron-down"
          className="text-ink-muted pointer-events-none absolute end-3 top-1/2 -translate-y-1/2"
        />
      </div>
    </FormField>
  );
}
