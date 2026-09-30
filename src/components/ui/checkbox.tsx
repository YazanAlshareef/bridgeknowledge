import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/cn";

import { CHOICE_ROW_CLASS } from "./field";

/**
 * A native checkbox in a clickable row. It is the browser's own control,
 * tinted with `accent-accent` (the accent colour token), so keyboard, form
 * submission and assistive technology work with no JavaScript.
 */
export function Checkbox({
  label,
  className,
  ...rest
}: Omit<ComponentPropsWithoutRef<"input">, "type" | "children"> & {
  label: ReactNode;
}) {
  return (
    <label className={cn(CHOICE_ROW_CLASS, className)}>
      <input
        type="checkbox"
        className="accent-accent size-5 shrink-0"
        {...rest}
      />
      <span>{label}</span>
    </label>
  );
}
