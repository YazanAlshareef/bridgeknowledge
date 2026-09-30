import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/cn";

import { CHOICE_ROW_CLASS } from "./field";

/**
 * A native radio in a clickable row. Give every radio of a group the same
 * `name`, and wrap the group in a `<fieldset>` with a `<legend>`.
 */
export function Radio({
  label,
  className,
  ...rest
}: Omit<ComponentPropsWithoutRef<"input">, "type" | "children"> & {
  label: ReactNode;
}) {
  return (
    <label className={cn(CHOICE_ROW_CLASS, className)}>
      <input type="radio" className="accent-accent size-5 shrink-0" {...rest} />
      <span>{label}</span>
    </label>
  );
}
