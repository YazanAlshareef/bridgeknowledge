"use client";

import { useSyncExternalStore } from "react";

/**
 * False on the server and on the first client render, true once React has
 * taken over. A control that does nothing without a script (the apply card's
 * "Start application") marks itself `data-hydrated` from this, so a test, or a
 * person on a slow connection, can tell a live control from one that has not
 * woken up yet.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
