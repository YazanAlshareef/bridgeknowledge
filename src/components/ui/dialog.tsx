"use client";

import { useId, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { IconButton } from "./icon-button";
import { useModalDialog } from "./use-modal-dialog";

const CLOSE: Record<Locale, string> = { en: "Close", ar: "إغلاق" };

/**
 * A modal dialog on a native `<dialog>` opened with `showModal()`.
 *
 * Controlled: render it with `open` and give it an `onClose` that sets `open`
 * false. Escape and a click on the backdrop call `onClose`; focus moves into
 * the dialog when it opens and back to whatever opened it when it closes. The
 * title is an `h2` and names the dialog (`aria-labelledby`).
 *
 * Use it for a decision or a short task that must be finished or dismissed.
 * For a long form or a set of filters, use Sheet.
 *
 * The `<dialog>` element itself carries no padding: a click whose target is
 * the element is a click on the backdrop, so the content lives in a child.
 */
export function Dialog({
  open,
  onClose,
  onClosed,
  title,
  description,
  children,
  locale,
  className,
}: {
  open: boolean;
  onClose: () => void;
  /** Once it has really closed (its exit has played). See `useModalDialog`. */
  onClosed?: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  locale: Locale;
  className?: string;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const { ref, dialogProps } = useModalDialog({ open, onClose, onClosed });

  return (
    <dialog
      ref={ref}
      data-surface
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={cn(
        // `bk-overlay-fast`: the backdrop leaves in the panel's 120 ms, not
        // its own 200 ms (globals.css).
        "bk-overlay bk-overlay-fast bg-surface text-ink rounded-panel shadow-sheet backdrop:bg-band/60 m-auto w-[min(32rem,calc(100vw-2rem))] max-w-none border-0 p-0",
        // Fades and scales in from @starting-style (from 95%, never from
        // nothing) and back out through `data-closing`, which the hook sets
        // when `open` goes false and holds for the transition's own duration
        // before it calls close(). A modal is not anchored to a trigger, so it
        // scales from its centre. Under reduced motion the transition is none,
        // the hook sees a 0 ms exit and closes at once: nothing is hidden.
        "ease-emphasised transition-[opacity,scale] duration-200 data-closing:scale-95 data-closing:opacity-0 data-closing:duration-120 motion-reduce:transition-none starting:open:scale-95 starting:open:opacity-0",
        className,
      )}
      {...dialogProps}
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <h2
            id={titleId}
            className="text-h3 pt-2 font-semibold text-balance rtl:tracking-normal"
          >
            {title}
          </h2>
          <IconButton
            icon="x"
            label={CLOSE[locale]}
            className="-me-2 -mt-1"
            onClick={onClose}
          />
        </div>
        {description && (
          <p id={descriptionId} className="text-ink-muted mt-2 text-sm">
            {description}
          </p>
        )}
        {children && <div className="mt-4">{children}</div>}
      </div>
    </dialog>
  );
}
