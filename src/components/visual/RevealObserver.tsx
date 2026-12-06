"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { createRevealer, type Revealer } from "./reveal";

/**
 * Restrained scroll reveals (D-0076). Mounted once in the root layout; renders
 * nothing. Elements opt in with a `data-reveal` attribute, and this hides the
 * ones below the fold and lets each ease in once as it scrolls into view. The
 * motion is CSS (`.bk-reveal-*` in globals.css); `reveal.ts` decides what to
 * hide and when, and does nothing under reduced motion or without
 * `IntersectionObserver`.
 *
 * The page is scanned again whenever the path or the query string changes, so
 * a client-side navigation or a filter change reveals what it brings in.
 */
function Scanner() {
  const revealer = useRef<Revealer | null>(null);
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    revealer.current = createRevealer();
    return () => revealer.current?.disconnect();
  }, []);

  useEffect(() => {
    revealer.current?.scan(document);
  }, [pathname, search]);

  return null;
}

export function RevealObserver() {
  // `useSearchParams` needs a boundary; nothing here is worth waiting for.
  return (
    <Suspense fallback={null}>
      <Scanner />
    </Suspense>
  );
}
