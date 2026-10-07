"use client";

import { useId, type ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { IconButton } from "./icon-button";
import { useModalDialog } from "./use-modal-dialog";

const CLOSE: Record<Locale, string> = { en: "Close", ar: "إغلاق" };

/**
 * A sheet on the same native-dialog mechanics as Dialog (controlled `open`,
 * Escape and backdrop close, focus in and back, scroll lock).
 *
 * Under `sm` it is a bottom sheet: full width, at most 85% of the viewport
 * tall, a drag-handle cue on top. From `sm` up it is a side panel that slides
 * in from the inline-END edge, so it comes from the right in English and the
 * left in Arabic. The body scrolls; the header and the optional `footer`
 * stay put, which is where a "Show 24 schools" button belongs.
 *
 * The handle is a visual cue only. It is not draggable, so it is not
 * announced and is not a control.
 *
 * `display: flex` is applied only under `open:`. Putting it on the base
 * class would override the UA `dialog:not([open]) { display: none }` and
 * leave a closed sheet showing.
 */
export function Sheet({
  open,
  onClose,
  onClosed,
  title,
  description,
  children,
  footer,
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
  /** Sticky at the bottom of the sheet, for the primary action. */
  footer?: ReactNode;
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
        "bk-overlay bg-surface text-ink shadow-sheet backdrop:bg-band/60 m-0 max-h-[85dvh] w-full max-w-none flex-col overflow-hidden border-0 p-0 open:flex",
        // Mobile: pinned to the bottom edge.
        "rounded-ss-panel rounded-se-panel start-0 end-0 top-auto bottom-0",
        // sm and up: full-height panel on the inline-end edge.
        "sm:rounded-ss-panel sm:rounded-es-panel sm:start-auto sm:end-0 sm:top-0 sm:h-dvh sm:max-h-none sm:w-[min(28rem,100vw)] sm:rounded-se-none sm:rounded-ee-none",
        // Slide in from the bottom (mobile) or the end edge (sm and up), and
        // back out the way it came (`data-closing`, set by the hook, which
        // calls close() when the transition is done). The end edge is logical:
        // `--bk-flip` is -1 in a right-to-left page, so the panel comes from
        // the left in Arabic. Only `translate` moves; the backdrop fades on
        // its own (`.bk-overlay` in globals.css).
        "ease-emphasised transition-[translate] duration-320 motion-reduce:transition-none starting:open:translate-y-full sm:starting:open:translate-x-[calc(100%*var(--bk-flip))] sm:starting:open:translate-y-0",
        "data-closing:translate-y-full data-closing:duration-200 sm:data-closing:translate-x-[calc(100%*var(--bk-flip))] sm:data-closing:translate-y-0",
        className,
      )}
      {...dialogProps}
    >
      <div
        aria-hidden="true"
        className="bg-line-strong mx-auto mt-3 h-1 w-10 shrink-0 rounded-full sm:hidden"
      />
      {/* A hairline always, so scrolled content that slides up under the title
          does not read as part of it. */}
      <div className="border-line flex shrink-0 items-start justify-between gap-4 border-b px-6 pt-4 pb-4 sm:pt-5">
        <div className="min-w-0 pt-2">
          <h2
            id={titleId}
            className="text-h3 font-semibold text-balance rtl:tracking-normal"
          >
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="text-ink-muted mt-1 text-sm">
              {description}
            </p>
          )}
        </div>
        <IconButton
          icon="x"
          label={CLOSE[locale]}
          size="sm"
          className="-me-2 -mt-1"
          onClick={onClose}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">{children}</div>
      {footer && (
        <div className="border-line bg-surface shrink-0 border-t px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {footer}
        </div>
      )}
    </dialog>
  );
}
