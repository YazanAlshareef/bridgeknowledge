import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/** Standard page gutter and max width. Use instead of ad-hoc mx-auto/px-*. */
export function Container({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6", className)}>
      {children}
    </div>
  );
}
