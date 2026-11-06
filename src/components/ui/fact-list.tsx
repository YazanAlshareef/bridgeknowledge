import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

import { CARD_TEXT_CLASS } from "./card";

export interface Fact {
  label: string;
  value: ReactNode;
  /** Spans both columns on a phone, for a value that is several lines long. */
  wide?: boolean;
}

/**
 * Key facts as a description list: two columns on a phone, up to four from
 * `lg`. `dl` / `dt` / `dd` is the right structure (a screen reader announces
 * each label with its value), and `tabular-nums` keeps figures aligned when
 * several lists stack. No fixed heights: an Arabic label may wrap.
 */
/** `lg` column counts a list may ask for; the default is four. */
const LG_COLUMNS = {
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
  5: "lg:grid-cols-5",
} as const;

export function FactList({
  items,
  tone = "default",
  columns = 4,
  selectable = false,
  className,
}: {
  items: readonly Fact[];
  /** `band` is for a list on an ink band (`band-muted` labels, `band-ink` values). */
  tone?: "default" | "band";
  /** How many columns from `lg`: a row of five facts reads better in five. */
  columns?: keyof typeof LG_COLUMNS;
  /**
   * For a list on a whole-card-link card: raise each label and value above the
   * stretched link so it can be selected and copied (`CARD_TEXT_CLASS`).
   */
  selectable?: boolean;
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-x-6 gap-y-5",
        LG_COLUMNS[columns],
        className,
      )}
    >
      {items.map((item, index) => (
        <div
          key={`${index}-${item.label}`}
          className={cn("min-w-0", item.wide && "col-span-2 lg:col-span-1")}
        >
          <dt
            className={cn(
              "text-sm",
              tone === "band" ? "text-band-muted" : "text-ink-muted",
              selectable && CARD_TEXT_CLASS,
            )}
          >
            {item.label}
          </dt>
          <dd
            className={cn(
              "mt-1 text-lg font-medium tabular-nums",
              tone === "band" ? "text-band-ink" : "text-ink",
              selectable && CARD_TEXT_CLASS,
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
