"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type MouseEvent,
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
 * - **Scroll lock.** A modal dialog does not stop the page behind it from
 *   scrolling. `overflow: hidden` on `<html>` while any overlay is open,
 *   counted so two overlays do not unlock each other.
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

export function useModalDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const pressStartedOnBackdrop = useRef(false);
  // The latest callback without re-running the open/close effect.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      const active = document.activeElement;
      returnFocusTo.current = active instanceof HTMLElement ? active : null;
      dialog.showModal();
      lockScroll();
      return () => {
        unlockScroll();
        if (dialog.open) dialog.close();
        const target = returnFocusTo.current;
        returnFocusTo.current = null;
        if (target?.isConnected) target.focus();
      };
    }
  }, [open]);

  const onCancel = useCallback((event: SyntheticEvent<HTMLDialogElement>) => {
    // Escape. Keep the element open; the parent decides.
    event.preventDefault();
    onCloseRef.current();
  }, []);

  const onPointerDown = useCallback(
    (event: SyntheticEvent<HTMLDialogElement>) => {
      pressStartedOnBackdrop.current = event.target === event.currentTarget;
    },
    [],
  );

  const onClick = useCallback((event: MouseEvent<HTMLDialogElement>) => {
    // A click whose target is the <dialog> itself landed on its backdrop:
    // the panel's own content sits in a child element.
    const onBackdrop =
      event.target === event.currentTarget && pressStartedOnBackdrop.current;
    pressStartedOnBackdrop.current = false;
    if (onBackdrop) onCloseRef.current();
  }, []);

  return { ref, dialogProps: { onCancel, onPointerDown, onClick } };
}
