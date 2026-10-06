import Link from "next/link";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";
import type { ApplicationStatus } from "@/server/domain/enums";

import { QuotedTotalLine, type Quoted } from "./QuotedTotal";
import { StatusBadge } from "./StatusBadge";
import { UnreadBadge } from "./UnreadBadge";

/**
 * One application in a list: the dashboard's and the school's queue. The whole
 * card is the link, so the link's name carries the reference, the title, the
 * status and the unread count. (A stretched title link would name only the
 * title and leave the status and the unread phrase outside it.)
 *
 * Presentational: the page decides the title (the school for an applicant, the
 * applicant for a school) and the status wording for its audience, and passes
 * the STORED quote. No fixed height: Arabic runs longer than English.
 */
export function ApplicationCard({
  href,
  reference,
  title,
  subtitle,
  forPerson,
  status,
  statusLabel,
  unread,
  quoted,
  locale,
  className,
}: {
  href: string;
  reference: string;
  title: string;
  subtitle: string;
  /** "For Layla Family", when the viewer holds applications for several people. */
  forPerson?: string;
  status: ApplicationStatus;
  statusLabel: string;
  unread: number;
  quoted: Quoted | null;
  locale: Locale;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "border-line bg-surface hover:border-line-strong rounded-card ease-standard flex h-full min-w-0 flex-col border p-5 transition-colors duration-200",
        className,
      )}
    >
      <span className="text-ink-muted text-xs font-medium tracking-wide tabular-nums">
        {reference}
      </span>
      <span className="text-ink mt-1 font-semibold text-balance wrap-anywhere">
        <bdi>{title}</bdi>
      </span>
      <span className="text-ink-muted text-sm wrap-anywhere">
        <bdi>{subtitle}</bdi>
      </span>
      {forPerson && (
        <span className="text-ink-muted text-sm wrap-anywhere">
          <bdi>{forPerson}</bdi>
        </span>
      )}
      <span className="mt-3 flex flex-wrap items-center gap-2">
        <StatusBadge status={status} label={statusLabel} />
        <UnreadBadge count={unread} locale={locale} />
      </span>
      {quoted && (
        <span className="mt-auto block pt-4">
          <QuotedTotalLine
            quoted={quoted}
            draft={status === "draft"}
            locale={locale}
            className="border-line border-t pt-3"
          />
        </span>
      )}
    </Link>
  );
}
