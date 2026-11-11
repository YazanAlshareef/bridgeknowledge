import Link from "next/link";
import { Fragment } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { Icon } from "./icon";

const NAV_LABEL: Record<Locale, string> = {
  en: "Breadcrumb",
  ar: "مسار التنقل",
};

export interface BreadcrumbItem {
  label: string;
  /** Omit on the last item: the current page is text, not a link. */
  href?: string;
}

/**
 * Where you are. The last item is the current page: `aria-current="page"`,
 * plain text in `ink`, not a link. The separators are chevrons, which are
 * directional icons and so mirror in Arabic, and `aria-hidden`, so a screen
 * reader reads the list, not a string of "greater than".
 */
export function Breadcrumbs({
  items,
  locale,
  tone = "default",
  label,
}: {
  items: readonly BreadcrumbItem[];
  locale: Locale;
  /** `band` is for a trail on an ink band. */
  tone?: "default" | "band";
  /**
   * The landmark's name, when more than one trail is on a page (a landmark
   * name has to be unique among the same kind). Omit it for the usual one.
   */
  label?: string;
}) {
  const band = tone === "band";
  return (
    <nav aria-label={label ?? NAV_LABEL[locale]}>
      <ol
        className={cn(
          "flex flex-wrap items-center gap-x-1 text-sm",
          band ? "text-band-muted" : "text-ink-muted",
        )}
      >
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <Fragment key={`${index}-${item.label}`}>
              <li
                className={cn(
                  "flex items-center",
                  isLast && "max-w-full min-w-0",
                )}
              >
                {isLast || !item.href ? (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    // The current page is one line with an ellipsis: a long
                    // school name already wraps in the heading below.
                    title={isLast ? item.label : undefined}
                    // The leaf takes its own direction from its text: an English
                    // name in an Arabic page is clipped at its END (the ellipsis
                    // on the right), not at its start (Q8). No <bdi> here: a
                    // dir="auto" box ignores a <bdi>'s text when it decides.
                    dir={isLast ? "auto" : undefined}
                    className={cn(
                      "py-2 font-medium",
                      isLast && "min-w-0 truncate",
                      band ? "text-band-ink" : "text-ink",
                    )}
                  >
                    {isLast ? item.label : <bdi>{item.label}</bdi>}
                  </span>
                ) : (
                  <Link
                    href={item.href}
                    className={cn(
                      "py-2 underline-offset-4 hover:underline pointer-coarse:py-3",
                      band ? "hover:text-band-ink" : "hover:text-ink",
                    )}
                  >
                    <bdi>{item.label}</bdi>
                  </Link>
                )}
              </li>
              {!isLast && (
                <li aria-hidden="true" className="flex items-center">
                  <Icon name="chevron-right" size={16} />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
