"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import type { Locale } from "@/lib/locale";
import { localizedHref, stripLocale } from "@/lib/locale-path";

import { buttonClassName } from "./button";

/**
 * The header's "Create account" action.
 *
 * A screen has one primary action (D-0030, one solid-cobalt button). On the
 * homepage that is the search in the hero, and the header sits right above it,
 * so a second solid cobalt button in the same first viewport made two of them
 * (found in the W3 review). There the header's action is outlined (secondary);
 * on every other page it is the page's one primary action, as before.
 *
 * A client component only to read the path. It is still a server-rendered link
 * to `/register`, outlined or solid from the first paint.
 */
export function HeaderCta({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  const onHome = stripLocale(usePathname() ?? "/") === "/";
  return (
    <Link
      href={localizedHref("/register", locale)}
      className={buttonClassName(onHome ? "secondary" : "primary")}
    >
      {children}
    </Link>
  );
}
