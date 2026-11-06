"use client";

import { useEffect, useRef, type MouseEvent } from "react";

import { cn } from "@/lib/cn";

import { Icon } from "./icon";

export interface SummaryError {
  /** The id of the control the message is about. */
  id: string;
  message: string;
}

/**
 * What a form shows, and moves focus to, when it will not submit because of
 * what was typed (D-0058). A `role="alert"` region with a heading and one link
 * per invalid field; the field keeps its own message, `aria-invalid` and
 * `aria-describedby`.
 *
 * A link is a real `#id` link, so it works before a script has loaded and in a
 * server-rendered page; with a script it focuses the control (and a radio
 * group or search box is reached the same way, by the id of its first control).
 *
 * `focusKey` is a number the form raises on every failed submit, so the
 * summary takes focus again when the same mistake is made twice. It is not
 * focused by an edit that clears one message.
 */
export function ErrorSummary({
  title,
  errors,
  focusKey,
  className,
}: {
  title: string;
  errors: readonly SummaryError[];
  focusKey?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const has = errors.length > 0;

  useEffect(() => {
    if (has && focusKey !== undefined) ref.current?.focus();
    // Only a new attempt moves focus, not a message that changes under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);

  if (!has) return null;

  function goTo(event: MouseEvent<HTMLAnchorElement>, id: string) {
    const target = document.getElementById(id);
    if (!target) return; // leave the link to do its own thing
    event.preventDefault();
    target.focus();
  }

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      data-error-summary
      className={cn(
        "border-danger bg-danger-subtle text-ink rounded-control border px-3 py-2.5 text-sm",
        className,
      )}
    >
      <p className="flex items-start gap-2 font-semibold">
        <Icon
          name="alert-triangle"
          size={18}
          className="text-danger mt-0.5 shrink-0"
        />
        <span>{title}</span>
      </p>
      <ul className="mt-2 list-disc space-y-1 ps-9">
        {errors.map((error) => (
          <li key={error.id}>
            <a
              href={`#${error.id}`}
              onClick={(event) => goTo(event, error.id)}
              className="text-ink inline-flex min-h-6 items-center underline underline-offset-4 pointer-coarse:min-h-11"
            >
              {error.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
