import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/cn";

import { Icon, type IconName } from "./icon";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "link";
export type ButtonSize = "sm" | "md" | "lg";

/*
 * `disabled:not-aria-busy:opacity-60`: a button that is disabled dims, but a
 * LOADING button (disabled and `aria-busy`) keeps full colour. Its label is
 * something the person must read ("Saving"), and 60% white on cobalt over
 * paper is about 2.3:1. The spinner and aria-busy carry the busy state.
 */
const DIM = "disabled:not-aria-busy:opacity-60";

/** Shared with IconButton and the save heart: the press, in one place. */
export const PRESS =
  "active:not-disabled:scale-97 motion-reduce:active:not-disabled:scale-100";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  // `forced-colors:border`: Windows high contrast removes the fill, and a
  // button with no border is then a plain link. The border is drawn only there.
  primary: `bg-accent text-accent-ink hover:bg-accent-hover forced-colors:border ${DIM}`,
  secondary: `border border-line-strong bg-surface text-ink hover:bg-surface-sunken ${DIM}`,
  ghost: `text-ink hover:bg-surface-sunken ${DIM}`,
  // A link that happens to be a button element: no padding and no fixed
  // height, but a 24px minimum target (44px on a touch screen), and
  // underlined for the same reason TextLink is.
  link: `text-accent hover:text-accent-hover min-h-6 pointer-coarse:min-h-11 underline decoration-1 underline-offset-4 hover:decoration-2 ${DIM}`,
};

/**
 * Sizes. `sm` is 36px on a mouse and 44px on a touch screen, so it can sit in
 * dense desktop UI without becoming a small target on a phone.
 */
const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-9 gap-1.5 px-3 text-sm pointer-coarse:h-11",
  md: "h-11 gap-2 px-5 text-sm",
  lg: "h-13 gap-2 px-6 text-base",
};

/**
 * The button look, for a link that navigates. A `<button>` inside an `<a>`
 * is invalid HTML (two nested interactive elements, focused twice and
 * announced confusingly), so a link that should look like a button uses
 * this class string instead.
 *
 * `variant` and `className` keep their original positions, so every existing
 * `buttonClassName("secondary")` call is unchanged; `size` is appended.
 */
export function buttonClassName(
  variant: ButtonVariant = "primary",
  className?: string,
  size: ButtonSize = "md",
): string {
  return cn(
    "rounded-control inline-flex items-center justify-center font-medium transition-[color,background-color,border-color,scale] duration-120 ease-standard disabled:cursor-not-allowed aria-busy:pointer-events-none",
    // Press feedback: 97% for as long as it is held (the `fast` duration,
    // `standard` easing, `scale` only). A text-style link button does not
    // press; a disabled one does not either, and under reduced motion none do.
    variant !== "link" && PRESS,
    variant === "link" ? "gap-1.5 text-sm" : SIZE_CLASSES[size],
    VARIANT_CLASSES[variant],
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  iconStart,
  iconEnd,
  loading = false,
  disabled,
  className,
  children,
  ...rest
}: ComponentPropsWithoutRef<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconStart?: IconName;
  iconEnd?: IconName;
  /**
   * Shows a spinner and sets `aria-busy` and `aria-disabled`. It is NOT the
   * native `disabled`: a focused button that becomes disabled drops keyboard
   * focus to the document body, which strands a keyboard user at the top of
   * the page after every submit. The mouse cannot press it (`pointer-events`),
   * but a keyboard still can, and Button is a server component with no click
   * handler of its own: a caller that must not run twice guards its own
   * handler while busy (FilterPanel does). The label stays, so the width does
   * not jump.
   */
  loading?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      className={buttonClassName(variant, className, size)}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      {...rest}
    >
      {loading ? (
        <Icon
          name="loader"
          size={18}
          className="animate-spin motion-reduce:animate-none"
        />
      ) : (
        iconStart && <Icon name={iconStart} size={18} />
      )}
      {children}
      {iconEnd && <Icon name={iconEnd} size={18} />}
    </button>
  );
}
