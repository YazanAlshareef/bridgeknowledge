import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "secondary";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-ink-inverted hover:bg-primary-hover disabled:bg-ink-muted",
  secondary:
    "border border-border-subtle bg-surface-raised text-ink hover:bg-surface-muted",
};

/**
 * The button look, for a link that navigates. A `<button>` inside an `<a>`
 * is invalid HTML (two nested interactive elements, focused twice and
 * announced confusingly), so a link that should look like a button uses
 * this class string instead.
 */
export function buttonClassName(
  variant: ButtonVariant = "primary",
  className?: string,
): string {
  return cn(
    "rounded-token inline-flex h-11 items-center justify-center px-5 text-sm font-medium transition-colors disabled:cursor-not-allowed",
    VARIANT_CLASSES[variant],
    className,
  );
}

export function Button({
  variant = "primary",
  className,
  children,
  ...rest
}: ComponentPropsWithoutRef<"button"> & {
  variant?: ButtonVariant;
  children: ReactNode;
}) {
  return (
    <button className={buttonClassName(variant, className)} {...rest}>
      {children}
    </button>
  );
}
