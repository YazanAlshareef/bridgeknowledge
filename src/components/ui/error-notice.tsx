"use client";

import Link from "next/link";

import { Button, buttonClassName } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { SITE_COPY } from "./site-copy";

const COPY = {
  en: {
    title: "Something went wrong on our side",
    body: "This page could not load. The problem is ours, not yours. Try again in a moment.",
    retry: "Try again",
    home: SITE_COPY.en.goHome,
    reference: "Reference",
  },
  ar: {
    title: "صار خلل من عندنا",
    body: "ما قدرنا نفتح هالصفحة، والمشكلة من جهتنا مو منك. جرّب مرة ثانية بعد شوي.",
    retry: "جرّب مرة ثانية",
    home: SITE_COPY.ar.goHome,
    reference: "الرقم المرجعي",
  },
} satisfies Record<Locale, Record<string, string>>;

/**
 * What a visitor sees when a page fails on the server.
 *
 * Shown in both languages, one after the other: when the root layout itself
 * fails, the language cookie cannot be read here (it is `httpOnly`, and this
 * renders without the layout), and guessing wrong would leave half the
 * audience with a page they cannot read.
 *
 * Says nothing about the cause. The cause is in the server log, found by the
 * reference (Next's error digest); `/api/v1/health` says whether the
 * database is configured, reachable and migrated.
 */
export function ErrorNotice({
  digest,
  onRetry,
}: {
  digest?: string;
  onRetry: () => void;
}) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-10 px-4 py-16 sm:px-6"
    >
      {(["en", "ar"] as const).map((locale, index) => {
        const copy = COPY[locale];
        return (
          <section
            key={locale}
            lang={locale}
            dir={locale === "ar" ? "rtl" : "ltr"}
            className={cn(
              "text-start",
              index > 0 && "border-line border-t pt-10",
            )}
          >
            {/* The same message twice, one language after the other: the first
                is the page's heading, the second a heading beneath it, so the
                page has one h1. */}
            <Heading level={index === 0 ? 1 : 2} size="h2">
              {copy.title}
            </Heading>
            <p className="text-ink-muted mt-3 text-base leading-relaxed">
              {copy.body}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={onRetry}>{copy.retry}</Button>
              <Link href="/" className={buttonClassName("secondary")}>
                {copy.home}
              </Link>
            </div>
            {digest && (
              <p className="text-ink-muted mt-4 text-sm">
                {copy.reference}: <bdi className="tabular-nums">{digest}</bdi>
              </p>
            )}
          </section>
        );
      })}
    </main>
  );
}
