import Link from "next/link";
import { Fragment } from "react";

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
}: {
  items: readonly BreadcrumbItem[];
  locale: Locale;
}) {
  return (
    <nav aria-label={NAV_LABEL[locale]}>
      <ol className="text-ink-muted flex flex-wrap items-center gap-x-1 text-sm">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <Fragment key={`${index}-${item.label}`}>
              <li className="flex items-center">
                {isLast || !item.href ? (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className="text-ink py-2 font-medium"
                  >
                    {item.label}
                  </span>
                ) : (
                  <Link
                    href={item.href}
                    className="hover:text-ink py-2 underline-offset-4 hover:underline pointer-coarse:py-3"
                  >
                    {item.label}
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
