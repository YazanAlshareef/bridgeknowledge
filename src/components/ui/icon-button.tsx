import type { ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/cn";

import { PRESS } from "./button";
import { Icon, type IconName } from "./icon";

export type IconButtonVariant = "ghost" | "secondary" | "primary";
export type IconButtonSize = "sm" | "md";

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  ghost: "text-ink hover:bg-surface-sunken",
  secondary:
    "border border-line-strong bg-surface text-ink hover:bg-surface-sunken",
  primary:
    "bg-accent text-accent-ink hover:bg-accent-hover forced-colors:border",
};

/** `md` is 44px. `sm` is 36px on a mouse and 44px on a touch screen. */
const SIZE_CLASSES: Record<IconButtonSize, string> = {
  md: "size-11",
  sm: "size-9 pointer-coarse:size-11",
};

/**
 * The look of an icon-only control, for a link (`<a>`) that should look like
 * one. Whatever element wears it MUST have an `aria-label`: with no text, the
 * label is the control's only name.
 */
export function iconButtonClassName(
  variant: IconButtonVariant = "ghost",
  className?: string,
  size: IconButtonSize = "md",
): string {
  return cn(
    "rounded-control inline-flex shrink-0 items-center justify-center transition-[color,background-color,border-color,scale] duration-120 ease-standard disabled:cursor-not-allowed disabled:opacity-60",
    PRESS,
    SIZE_CLASSES[size],
    VARIANT_CLASSES[variant],
    className,
  );
}

/**
 * A button that is only an icon. `label` is required, not optional: it
 * becomes the `aria-label`, and an unlabelled icon button is announced as
 * just "button".
 */
export function IconButton({
  icon,
  label,
  variant = "ghost",
  size = "md",
  className,
  type = "button",
  ...rest
}: Omit<ComponentPropsWithoutRef<"button">, "aria-label" | "children"> & {
  icon: IconName;
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
}) {
  return (
    <button
      type={type}
      aria-label={label}
      className={iconButtonClassName(variant, className, size)}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}
