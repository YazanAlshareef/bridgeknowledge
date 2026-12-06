import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { PRESSABLE } from "./button";
import { Icon } from "./icon";

const CHIP_BASE =
  "inline-flex items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium";

/** 36px under a mouse, 44px on touch; `md` is 44px for every pointer. */
const CHIP_SIZE = {
  sm: "h-9 pointer-coarse:h-11",
  md: "h-11",
} as const;

/**
 * A filter you turn on and off: a pill wrapping a native checkbox, so it
 * submits with a GET form and works without JavaScript. `type="radio"` makes
 * one of a group of exclusive choices (give the group one `name`): it is
 * announced as a radio button and moves with the arrow keys.
 *
 * The checkbox is invisible and stretched over the pill (not shrunk to 1px, so
 * scrolling it into view clears a sticky bar by the pill's whole height); the
 * label is the pill. Selected is shown by the
 * tinted background, the accent border AND a tick, so it is never colour
 * alone. `has-checked` and `has-focus-visible` style the label from the state
 * of the input inside it.
 *
 * `size` is `sm` (36px with a mouse, 44px on touch) for a dense toolbar of
 * filters, and `md` (44px for every pointer) when the chip is the way to make
 * the page's main choice, such as the weeks of a course.
 */
export function FilterChip({
  children,
  className,
  type = "checkbox",
  size = "sm",
  ...rest
}: Omit<ComponentPropsWithoutRef<"input">, "type" | "children" | "size"> & {
  children: ReactNode;
  type?: "checkbox" | "radio";
  size?: keyof typeof CHIP_SIZE;
}) {
  return (
    <label
      className={cn(
        CHIP_BASE,
        CHIP_SIZE[size],
        // A disabled chip is not pressable (`:active` on the label would still
        // match while the pointer is down on its disabled input).
        !rest.disabled && PRESSABLE,
        "group border-control-border bg-surface text-ink hover:bg-surface-sunken relative",
        "has-checked:bg-accent-subtle has-checked:border-accent",
        "has-focus-visible:outline-focus has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
        className,
      )}
    >
      <input
        type={type}
        className="absolute inset-0 size-full opacity-0"
        {...rest}
      />
      <Icon
        name="check"
        size={16}
        className="relative hidden group-has-checked:block"
      />
      {/* Positioned, so it paints above the invisible input that covers the pill:
          a click on the words is a click on the words. */}
      <span className="relative">{children}</span>
    </label>
  );
}

const REMOVE_LABEL: Record<Locale, (label: string) => string> = {
  en: (label) => `Remove filter: ${label}`,
  ar: (label) => `إزالة الفلتر: ${label}`,
};

/**
 * An applied filter, shown so it can be taken off. With `href` it is a link
 * (the server-rendered case: the href is the same search without this
 * filter); without, it is a button, for a client component to wire up.
 */
export function RemovableChip({
  label,
  isolate,
  locale,
  href,
  className,
  ...rest
}: Omit<ComponentPropsWithoutRef<"button">, "children" | "aria-label"> & {
  /** The filter's visible text, for example "London". */
  label: string;
  /**
   * A part of `label` written by the visitor or in another script (a typed
   * name): drawn in a `<bdi>` so its punctuation and digits keep their place
   * inside a right-to-left label.
   */
  isolate?: string;
  locale: Locale;
  href?: string;
}) {
  const classes = cn(
    CHIP_BASE,
    CHIP_SIZE.sm,
    PRESSABLE,
    "border-accent bg-accent-subtle text-ink hover:bg-surface-sunken",
    className,
  );
  const at = isolate ? label.lastIndexOf(isolate) : -1;
  const content = (
    <>
      <span>
        {at >= 0 && isolate ? (
          <>
            {label.slice(0, at)}
            <bdi>{isolate}</bdi>
            {label.slice(at + isolate.length)}
          </>
        ) : (
          label
        )}
      </span>
      <Icon name="x" size={16} />
    </>
  );
  const ariaLabel = REMOVE_LABEL[locale](label);

  if (href !== undefined) {
    return (
      <Link href={href} aria-label={ariaLabel} className={classes}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" aria-label={ariaLabel} className={classes} {...rest}>
      {content}
    </button>
  );
}
