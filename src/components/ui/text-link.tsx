import Link from "next/link";
import type { ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { Icon } from "./icon";
import { VisuallyHidden } from "./visually-hidden";

const OPENS_IN_NEW_TAB: Record<Locale, string> = {
  en: "(opens in a new tab)",
  ar: "(يفتح في تبويب جديد)",
};

/**
 * An inline text link. It is underlined at rest: cobalt against the ink of the
 * sentence around it is only 2.7:1 (light) and 2.1:1 (dark), so colour alone
 * cannot mark it as a link (WCAG 1.4.1). Hover thickens the line and darkens
 * the colour. `external` opens a new tab, adds the external-link
 * icon, `rel="noopener noreferrer"`, and a spoken "(opens in a new tab)": a
 * new tab is a surprise to anyone who cannot see the icon.
 */
export function TextLink({
  href,
  children,
  external = false,
  locale = "en",
  tone = "default",
  className,
  ...rest
}: Omit<ComponentPropsWithoutRef<typeof Link>, "href" | "target" | "rel"> & {
  href: string;
  external?: boolean;
  /** `band` is for a link on an ink band, where cobalt is too faint. */
  tone?: "default" | "band";
  /** Language of the "opens in a new tab" note. Only used when `external`. */
  locale?: Locale;
}) {
  return (
    <Link
      href={href}
      className={cn(
        tone === "band"
          ? "text-band-ink hover:text-band-accent"
          : "text-accent hover:text-accent-hover",
        "underline decoration-1 underline-offset-4 hover:decoration-2",
        external && "inline-flex items-center gap-1",
        className,
      )}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      {...rest}
    >
      {children}
      {external && (
        <>
          <Icon name="external-link" size={14} />
          <VisuallyHidden>{OPENS_IN_NEW_TAB[locale]}</VisuallyHidden>
        </>
      )}
    </Link>
  );
}
