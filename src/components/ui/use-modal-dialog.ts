"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type MouseEvent,
  type PointerEvent,
  type SyntheticEvent,
} from "react";

/**
 * The mechanics Dialog and Sheet share, on a native `<dialog>`.
 *
 * `showModal()` gives, for free and correctly: the top layer, an inert page
 * behind, focus trapped in the dialog, and Escape as a `cancel` event. What
 * it does not give, and this adds:
 *
 * - **Controlled state.** `open` is the truth. Escape and a backdrop click
 *   ask the parent to close (`onClose`) rather than closing the element, so
 *   the two can never disagree.
 * - **Focus return.** The element focused before opening is refocused after
 *   closing. Browsers do this too, but not for an element that was removed
 *   and re-added, and relying on it silently is how it breaks.
 * - **Backdrop click.** A press that STARTS on the backdrop and ends on it.
 *   Selecting text inside the dialog and releasing outside must not close it.
 *   "On the backdrop" is decided by where the pointer IS (its coordinates
 *   against the dialog's bounding box), not by what the event target is. The
 *   `<dialog>` element is the target for its own padding, gaps and any strip
 *   not covered by a child (the top of a bottom sheet, beside the drag
 *   handle), so a target check closed the sheet when someone grabbed it.
 * - **Native close.** Escape is intercepted (`cancel`), but a
 *   `<form method="dialog">`, or the browser's own second-Escape rule, closes
 *   the element without a cancelable `cancel`. The `close` event tells the
 *   parent, so `open` cannot stay true over a closed element with the scroll
 *   still locked. If the parent declines, the dialog is opened again.
 * - **Scroll lock.** A modal dialog does not stop the page behind it from
 *   scrolling. `overflow: hidden` on `<html>` while any overlay is open,
 *   counted so two overlays do not unlock each other.
 * - **An exit that finishes before `close()`.** `close()` removes a dialog
 *   from the page on the spot, which would cut its exit transition off. When
 *   `open` goes false the dialog gets `data-closing` (its classes transition
 *   to the leaving state), and `close()`, the scroll unlock and the focus
 *   return wait for as long as that transition lasts, read from the element's
 *   own computed `transition-duration` (so the CSS is the only place the time
 *   is written, and `motion-reduce:transition-none` makes it 0 and the whole
 *   thing instant). Opening again mid-exit cancels the exit and the
 *   transition turns around from where it is. Unmounting closes at once.
 *
 * Client-only, and the dialog is closed on first render, so there is nothing
 * to hydrate wrongly.
 */

let lockCount = 0;
let previousOverflow = "";

function lockScroll() {
  if (lockCount === 0) {
    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
  }
  lockCount += 1;
}

function unlockScroll() {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    document.documentElement.style.overflow = previousOverflow;
  }
}

/**
 * How long the dialog's own exit transition takes, in ms: the longest
 * `transition-duration` plus its delay on the element, as the browser computes
 * it. 0 when nothing transitions (reduced motion, or no transition classes).
 */
export function transitionMs(durations: string, delays: string): number {
  const toMs = (list: string) =>
    list.split(",").map((part) => {
      const value = parseFloat(part);
      if (Number.isNaN(value)) return 0;
      return part.trim().endsWith("ms") ? value : value * 1000;
    });
  const duration = toMs(durations);
  const delay = toMs(delays);
  return Math.max(
    0,
    ...duration.map((d, i) => d + (delay[i % delay.length] ?? 0)),
  );
}

function exitTime(dialog: HTMLElement): number {
  const style = getComputedStyle(dialog);
  return transitionMs(style.transitionDuration, style.transitionDelay);
}

/** Is the pointer outside the dialog's box? (Its backdrop.) */
const outsideBox = (
  dialog: HTMLDialogElement,
  x: number,
  y: number,
): boolean => {
  const box = dialog.getBoundingClientRect();
  return x < box.left || x > box.right || y < box.top || y > box.bottom;
};

export function useModalDialog({
  open,
  onClose,
  onClosed,
}: {
  open: boolean;
  onClose: () => void;
  /**
   * Called once the dialog is really gone: exit played, element closed, page
   * unlocked, focus handed back. Not called on unmount. For a caller that has
   * to wait for the page to stop being inert (move focus, raise a toast).
   */
  onClosed?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const pressStartedOnBackdrop = useRef(false);
  // The latest callback without re-running the open/close effect.
  const onCloseRef = useRef(onClose);
  const onClosedRef = useRef(onClosed);
  const openRef = useRef(open);
  useEffect(() => {
    onCloseRef.current = onClose;
    onClosedRef.current = onClosed;
    openRef.current = open;
  });

  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const locked = useRef(false);

  /** Take the dialog off the page now: close, unlock, hand focus back. */
  const finishClose = useCallback((notify = true) => {
    const dialog = ref.current;
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = null;
    if (dialog) {
      dialog.removeAttribute("data-closing");
      if (dialog.open) dialog.close();
    }
    if (locked.current) {
      locked.current = false;
      unlockScroll();
    }
    const target = returnFocusTo.current;
    returnFocusTo.current = null;
    if (target?.isConnected) target.focus();
    if (notify) onClosedRef.current?.();
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      // Reopened while its exit was playing: cancel the exit. The element is
      // still open, so there is nothing to show again.
      if (closeTimer.current !== null) {
        clearTimeout(closeTimer.current);
        closeTimer.current = null;
        dialog.removeAttribute("data-closing");
      }
      if (!dialog.open) {
        const active = document.activeElement;
        returnFocusTo.current = active instanceof HTMLElement ? active : null;
        dialog.showModal();
        if (!locked.current) {
          locked.current = true;
          lockScroll();
        }
      }
      return;
    }

    // `open` went false. If the browser already closed the element (a
    // `<form method="dialog">`, its own second-Escape rule), there is no exit
    // to play: finish what close() would have meant (unlock, focus back).
    if (!dialog.open) {
      if (locked.current) finishClose();
      return;
    }
    // Otherwise play the exit, then close.
    if (closeTimer.current === null) {
      // Set first: the leaving state has its own duration, which is the one
      // to wait for.
      dialog.setAttribute("data-closing", "");
      const time = exitTime(dialog);
      if (time === 0) {
        finishClose();
      } else {
        closeTimer.current = setTimeout(() => finishClose(), time);
      }
    }
  }, [open, finishClose]);

  // Unmounting while open (a navigation, a parent that stopped rendering it)
  // closes at once: there is no one left to watch an exit.
  useEffect(() => () => finishClose(false), [finishClose]);

  const onCancel = useCallback((event: SyntheticEvent<HTMLDialogElement>) => {
    // Escape. Keep the element open; the parent decides.
    event.preventDefault();
    onCloseRef.current();
  }, []);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLDialogElement>) => {
      pressStartedOnBackdrop.current =
        event.target === event.currentTarget &&
        outsideBox(event.currentTarget, event.clientX, event.clientY);
    },
    [],
  );

  const onClick = useCallback((event: MouseEvent<HTMLDialogElement>) => {
    // `detail` is 0 for a click made by the keyboard or assistive technology,
    // which has no position: never a backdrop click.
    const onBackdrop =
      pressStartedOnBackdrop.current &&
      event.detail > 0 &&
      event.target === event.currentTarget &&
      outsideBox(event.currentTarget, event.clientX, event.clientY);
    pressStartedOnBackdrop.current = false;
    if (onBackdrop) onCloseRef.current();
  }, []);

  const onNativeClose = useCallback(
    (event: SyntheticEvent<HTMLDialogElement>) => {
      // Our own close() in the effect cleanup also fires this, after `open`
      // went false, and needs no second call.
      const dialog = event.currentTarget;
      // Also ignore a `close` that arrives after the dialog was opened again:
      // React StrictMode (`next dev`) runs the effect cleanup and the effect
      // back to back, close() then showModal(), and the queued event lands on
      // an open dialog. Treating it as a user close would shut a dialog that
      // mounted open.
      if (!openRef.current || dialog.open) return;
      onCloseRef.current();
      // If the parent declined, the element is closed while `open` is still
      // true. Put it back rather than leave a locked page with nothing on it.
      requestAnimationFrame(() => {
        if (openRef.current && dialog.isConnected && !dialog.open) {
          dialog.showModal();
        }
      });
    },
    [],
  );

  return {
    ref,
    dialogProps: {
      onCancel,
      onClose: onNativeClose,
      onPointerDown,
      onClick,
    },
  };
}
