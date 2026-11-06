import Link from "next/link";

import { cn } from "@/lib/cn";

export interface Stat {
  id: string;
  label: string;
  value: string;
  /** Where the figure leads, when there is something to look at. */
  href?: string;
  /** A figure worth a person's eyes. Marked by a rule and by words, not by colour alone. */
  attention?: boolean;
  hint?: string;
}

/**
 * The headline figures as one ruled strip, not a row of floating cards: they are
 * numbers to read across, and each can lead to the thing it counts.
 */
export function StatRow({ stats, label }: { stats: Stat[]; label: string }) {
  return (
    <dl
      aria-label={label}
      className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6 [&>div]:min-w-0"
    >
      {stats.map((stat) => (
        <div
          key={stat.id}
          data-stat={stat.id}
          className={cn(
            "border-line bg-surface rounded-card shadow-card border border-t-4 p-4",
            stat.attention ? "border-t-accent-2" : "border-t-accent",
          )}
        >
          {/* The link sits INSIDE the term: a link between the group and its
              <dt>/<dd> is not valid description-list markup. */}
          <dt className="text-ink-muted text-sm">
            {stat.href ? (
              <Link
                href={stat.href}
                className="focus-visible:outline-focus rounded-sm underline underline-offset-4"
              >
                {stat.label}
              </Link>
            ) : (
              stat.label
            )}
          </dt>
          <dd
            className={cn(
              "text-h2 mt-1 font-semibold tabular-nums",
              stat.attention && "text-ink",
            )}
          >
            {stat.value}
          </dd>
          {stat.hint && (
            <dd className="text-ink-muted mt-1 text-xs">{stat.hint}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}
