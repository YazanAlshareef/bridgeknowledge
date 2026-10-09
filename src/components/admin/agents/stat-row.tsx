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
      className="border-line bg-surface rounded-card grid grid-cols-2 divide-y border md:grid-cols-3 md:divide-y-0 lg:grid-cols-6 lg:divide-x rtl:lg:divide-x-reverse [&>div]:min-w-0 md:[&>div]:border-b-0"
    >
      {stats.map((stat) => (
        <div
          key={stat.id}
          data-stat={stat.id}
          className={cn("p-4", stat.attention && "border-s-accent border-s-4")}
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
