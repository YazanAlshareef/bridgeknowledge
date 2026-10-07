import { cn } from "@/lib/cn";

import { LABEL_CLASS } from "./field";

export interface SegmentedOption {
  value: string;
  label: string;
}

/**
 * A single-choice control drawn as connected segments (for example
 * "Any / Under 12 / Over 12" or a sort order).
 *
 * It is a fieldset of native radio inputs, so it needs no JavaScript: arrow
 * keys move the selection, the chosen value is submitted with the form, and
 * it reads as a labelled radio group to a screen reader. The radios are
 * invisible (`opacity-0`) and stretched over their segment, not shrunk to 1px:
 * a browser that scrolls a focused control into view measures the input, and
 * a 1px input left its segment half under a sticky bar. The label text is what
 * you see; the
 * `peer-*` classes on the sibling text draw the checked and focus states.
 * Checked is shown by a raised surface AND a border, not by colour alone. The
 * track has a `control-border` outline (3:1), the boundary that says where the
 * control is.
 */
export function SegmentedControl({
  name,
  legend,
  options,
  defaultValue,
  hideLegend = false,
  className,
}: {
  name: string;
  legend: string;
  options: readonly SegmentedOption[];
  /** Falls back to the first option, so the group always has a value. */
  defaultValue?: string;
  /** Keep the legend for assistive technology but do not show it. */
  hideLegend?: boolean;
  className?: string;
}) {
  const selected = defaultValue ?? options[0]?.value;
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className={hideLegend ? "sr-only" : LABEL_CLASS}>{legend}</legend>
      <div className="bg-surface-sunken border-control-border rounded-control inline-flex max-w-full border p-1">
        {options.map((option) => (
          <label key={option.value} className="relative flex cursor-pointer">
            <input
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={option.value === selected}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span className="text-ink-muted peer-checked:bg-surface peer-checked:text-ink peer-checked:border-accent peer-checked:inset-ring-accent rounded-control hover:text-ink peer-focus-visible:outline-focus ease-standard relative inline-flex h-9 items-center border border-transparent px-4 text-sm font-medium transition-colors duration-120 peer-checked:inset-ring-1 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 forced-colors:peer-checked:border-3 pointer-coarse:h-11">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
