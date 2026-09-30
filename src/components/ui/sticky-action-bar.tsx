import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * A bar pinned to the bottom of the screen that holds the one action the
 * page is for ("Start application", "Show 24 schools"). Mobile by default:
 * `mobileOnly` hides it from `sm` up, where the same action sits in the page.
 *
 * `pb-[env(safe-area-inset-bottom)]` keeps it above the home indicator on a
 * phone with one. The page must leave room at the bottom (`pb-24` or more)
 * or the bar covers the last content. `fixed={false}` renders it in flow, for
 * previewing it inside another container.
 *
 * Server-safe: it is layout, no behaviour.
 */
export function StickyActionBar({
  children,
  mobileOnly = true,
  fixed = true,
  className,
}: {
  children: ReactNode;
  mobileOnly?: boolean;
  fixed?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-line bg-surface border-t pb-[env(safe-area-inset-bottom)]",
        fixed && "fixed inset-x-0 bottom-0 z-30",
        mobileOnly && "sm:hidden",
        className,
      )}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        {children}
      </div>
    </div>
  );
}
