import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * A bar pinned to the bottom of the screen that holds the one action the
 * page is for ("Start application", "Show 24 schools"). Mobile by default:
 * `mobileOnly` hides it from `sm` up, where the same action sits in the page.
 *
 * `pb-[env(safe-area-inset-bottom)]` keeps it above the home indicator on a
 * phone with one.
 *
 * The bar reserves its own room, and a page does not need `pb-24`: a fixed bar
 * sets `data-action-bar`, and a `body:has([data-action-bar])` rule in
 * globals.css pads the bottom of `<body>` by the bar's height (5rem plus the
 * safe area). It has to be the body, not `<main>`: the site footer comes after
 * `<main>`, and what a fixed bar covers at the end of the page is the last
 * ~5rem of the DOCUMENT, which is the footer and its compliance sentence. The
 * room is only claimed where the bar shows (phones, for the default
 * `mobileOnly`). Keep the bar to one row of controls; a taller bar needs a
 * taller reservation. `fixed={false}` renders it in flow, for previewing it
 * inside another container, and claims nothing.
 *
 * Server-safe: it is layout, no behaviour.
 */
export function StickyActionBar({
  children,
  mobileOnly = true,
  hideFrom = "sm",
  fixed = true,
  className,
}: {
  children: ReactNode;
  mobileOnly?: boolean;
  /**
   * Where a `mobileOnly` bar gives way to the in-page action: `sm` (640px,
   * the default) or `lg` (1024px), for a page whose action only sits beside
   * the content from `lg`, so a tablet keeps the bar. The room it reserves
   * ends at the same width.
   */
  hideFrom?: "sm" | "lg";
  fixed?: boolean;
  className?: string;
}) {
  return (
    <div
      data-action-bar={
        fixed
          ? mobileOnly
            ? hideFrom === "lg"
              ? "tablet"
              : "phone"
            : "always"
          : undefined
      }
      className={cn(
        "border-line bg-surface border-t pb-[env(safe-area-inset-bottom)]",
        fixed && "fixed inset-x-0 bottom-0 z-30",
        mobileOnly && (hideFrom === "lg" ? "lg:hidden" : "sm:hidden"),
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        {children}
      </div>
    </div>
  );
}
