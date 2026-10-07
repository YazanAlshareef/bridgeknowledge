import Link from "next/link";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { Icon } from "./icon";
import { VisuallyHidden } from "./visually-hidden";

const COPY: Record<
  Locale,
  {
    nav: string;
    prev: string;
    next: string;
    page: (n: number) => string;
    of: (total: number) => string;
  }
> = {
  en: {
    nav: "Pagination",
    prev: "Previous page",
    next: "Next page",
    page: (n) => `Page ${n}`,
    of: (total) => `of ${total}`,
  },
  ar: {
    nav: "التنقل بين الصفحات",
    prev: "الصفحة السابقة",
    next: "الصفحة التالية",
    page: (n) => `صفحة ${n}`,
    of: (total) => `من ${total}`,
  },
};

/**
 * Which page numbers to show: the first, the last, and the current page with
 * one neighbour each side. A gap of exactly one page shows that page (an
 * ellipsis standing in for a single number saves no space); a bigger gap
 * shows an ellipsis. `null` in the result is an ellipsis.
 */
export function pageWindow(
  page: number,
  totalPages: number,
): Array<number | null> {
  const wanted = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const pages = [...wanted]
    .filter((n) => n >= 1 && n <= totalPages)
    .sort((a, b) => a - b);

  const out: Array<number | null> = [];
  pages.forEach((n, index) => {
    const previous = pages[index - 1];
    if (previous !== undefined) {
      if (n - previous === 2) out.push(previous + 1);
      else if (n - previous > 2) out.push(null);
    }
    out.push(n);
  });
  return out;
}

const ITEM =
  "rounded-control inline-flex size-11 items-center justify-center text-sm tabular-nums transition-colors duration-120 ease-standard";

/**
 * Numbered pagination made of plain links, so it works without JavaScript and
 * every page has its own URL. `href` builds that URL from a page number.
 *
 * Previous and next are links, except at the ends, where they are
 * `role="link" aria-disabled="true"` spans with an `aria-label`: not
 * navigable (a disabled link that still navigates is a trap), but announced
 * as "Previous page, link, dimmed" instead of vanishing. `aria-label` is only
 * valid on an element with a role, which is why the role is there. The current
 * page is a span named by real, visually hidden text ("Page 5") beside its
 * visible number. Every target is 44px square.
 *
 * `page` is clamped to 1..totalPages.
 */
export function Pagination({
  page,
  totalPages,
  href,
  locale,
  className,
  label,
}: {
  page: number;
  totalPages: number;
  href: (page: number) => string;
  locale: Locale;
  className?: string;
  /** The landmark's name, when a page has more than one pager. */
  label?: string;
}) {
  if (totalPages <= 1) return null;
  const copy = COPY[locale];
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), totalPages);
  const items = pageWindow(current, totalPages);

  return (
    <nav aria-label={label ?? copy.nav} className={className}>
      <ul className="flex flex-wrap items-center justify-center gap-1">
        <li>
          {current > 1 ? (
            <Link
              href={href(current - 1)}
              rel="prev"
              aria-label={copy.prev}
              className={cn(ITEM, "text-ink hover:bg-surface-sunken")}
            >
              <Icon name="chevron-left" />
            </Link>
          ) : (
            <span
              role="link"
              aria-disabled="true"
              aria-label={copy.prev}
              className={cn(ITEM, "text-ink-muted opacity-60")}
            >
              <Icon name="chevron-left" />
            </span>
          )}
        </li>

        {items.map((item, index) =>
          item === null ? (
            <li
              key={`gap-${index}`}
              aria-hidden="true"
              className="hidden sm:list-item"
            >
              <span className={cn(ITEM, "text-ink-muted")}>…</span>
            </li>
          ) : (
            <li
              key={item}
              className={item === current ? undefined : "hidden sm:list-item"}
            >
              {item === current ? (
                <span
                  aria-current="page"
                  className={cn(
                    ITEM,
                    "border-accent bg-accent-subtle text-ink border font-semibold",
                  )}
                >
                  <VisuallyHidden>{copy.page(item)}</VisuallyHidden>
                  <span aria-hidden="true">{item}</span>
                </span>
              ) : (
                <Link
                  href={href(item)}
                  aria-label={copy.page(item)}
                  className={cn(ITEM, "text-ink hover:bg-surface-sunken")}
                >
                  {item}
                </Link>
              )}
            </li>
          ),
        )}

        {/* Phones show only the current page, so say how many there are. */}
        <li className="text-ink-muted px-1 text-sm sm:hidden">
          {copy.of(totalPages)}
        </li>

        <li>
          {current < totalPages ? (
            <Link
              href={href(current + 1)}
              rel="next"
              aria-label={copy.next}
              className={cn(ITEM, "text-ink hover:bg-surface-sunken")}
            >
              <Icon name="chevron-right" />
            </Link>
          ) : (
            <span
              role="link"
              aria-disabled="true"
              aria-label={copy.next}
              className={cn(ITEM, "text-ink-muted opacity-60")}
            >
              <Icon name="chevron-right" />
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}
