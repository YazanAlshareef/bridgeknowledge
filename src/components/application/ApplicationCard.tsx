import Link from "next/link";

import { CARD_TEXT_CLASS } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";
import type { ApplicationStatus } from "@/server/domain/enums";

import { CopyReferenceButton } from "./CopyReferenceButton";
import { APPLICATION_COPY } from "./application-copy";
import { QuotedTotalLine, type Quoted } from "./QuotedTotal";
import { StatusBadge } from "./StatusBadge";
import { UnreadBadge } from "./UnreadBadge";

/**
 * One application in a list: the dashboard's and the school's queue.
 *
 * The title is the link, stretched over the whole card (`Card`'s pattern), so
 * the card is one click target. The reference and the quoted total sit above
 * the stretched link (`CARD_TEXT_CLASS`) so they can be selected and copied,
 * and a copy button sits beside the reference. The link's accessible name is
 * still made of the whole card (`aria-labelledby`: reference, title, course,
 * whose it is, status and unread count, quote), as it was when the card was one
 * link, so a screen reader hears the same thing and the status is not lost
 * to a title-only name.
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
  audience = "applicant",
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
  /** Who is reading: a school is asked to settle an unquoted price. */
  audience?: "applicant" | "school";
  locale: Locale;
  className?: string;
}) {
  // A reference is unique, so it makes the ids unique on a page of cards.
  const id = `application-${reference.replace(/[^A-Za-z0-9_-]/g, "-")}`;
  const parts = [
    `${id}-reference`,
    `${id}-title`,
    `${id}-subtitle`,
    forPerson && `${id}-for`,
    `${id}-state`,
    (quoted || status !== "draft") && `${id}-quote`,
  ].filter(Boolean);

  return (
    <div
      className={cn(
        "border-line bg-surface hover:border-line-strong rounded-card relative flex h-full min-w-0 flex-col border p-5",
        className,
      )}
    >
      <div className="-my-3 flex items-center gap-1">
        <span
          id={`${id}-reference`}
          className={cn(
            "text-ink-muted text-xs font-medium tracking-wide tabular-nums",
            CARD_TEXT_CLASS,
          )}
        >
          {reference}
        </span>
        <CopyReferenceButton reference={reference} locale={locale} />
      </div>
      <Link
        id={`${id}-title`}
        href={href}
        aria-labelledby={parts.join(" ")}
        className="text-ink after:rounded-card mt-3 w-fit max-w-full font-semibold text-balance wrap-anywhere after:absolute after:inset-0"
      >
        <bdi>{title}</bdi>
      </Link>
      <span
        id={`${id}-subtitle`}
        className="text-ink-muted text-sm wrap-anywhere"
      >
        <bdi>{subtitle}</bdi>
      </span>
      {forPerson && (
        <span id={`${id}-for`} className="text-ink-muted text-sm wrap-anywhere">
          <bdi>{forPerson}</bdi>
        </span>
      )}
      <span
        id={`${id}-state`}
        className="mt-3 flex flex-wrap items-center gap-2"
      >
        <StatusBadge status={status} label={statusLabel} />
        <UnreadBadge count={unread} locale={locale} />
      </span>
      {quoted ? (
        <span id={`${id}-quote`} className="mt-auto block pt-4">
          <QuotedTotalLine
            quoted={quoted}
            draft={status === "draft"}
            locale={locale}
            selectable
            className="border-line border-t pt-3"
          />
        </span>
      ) : (
        status !== "draft" && (
          // An indicative quote stores no total (NULL): say so, not nothing.
          <span
            id={`${id}-quote`}
            className="border-line text-ink-muted mt-auto block border-t pt-3 text-sm"
          >
            {audience === "school"
              ? APPLICATION_COPY[locale].priceToConfirmSchool
              : APPLICATION_COPY[locale].priceToConfirm}
          </span>
        )
      )}
    </div>
  );
}
