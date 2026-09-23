import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "secondary";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-ink-inverted hover:bg-primary-hover disabled:bg-ink-muted",
  secondary:
    "border border-border-subtle bg-surface-raised text-ink hover:bg-surface-muted",
};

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
    <button
      className={cn(
        "inline-flex h-11 items-center justify-center rounded-[--radius-token] px-5 text-sm font-medium transition-colors disabled:cursor-not-allowed",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
