import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export interface Fact {
  label: string;
  value: ReactNode;
}

/**
 * Key facts as a description list: two columns on a phone, up to four from
 * `lg`. `dl` / `dt` / `dd` is the right structure (a screen reader announces
 * each label with its value), and `tabular-nums` keeps figures aligned when
 * several lists stack. No fixed heights: an Arabic label may wrap.
 */
export function FactList({
  items,
  className,
}: {
  items: readonly Fact[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4",
        className,
      )}
    >
      {items.map((item, index) => (
        <div key={`${index}-${item.label}`} className="min-w-0">
          <dt className="text-ink-muted text-sm">{item.label}</dt>
          <dd className="text-ink mt-1 text-lg font-medium tabular-nums">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
