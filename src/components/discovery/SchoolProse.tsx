import type { ReactNode } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

/**
 * A school's own prose (summary, description) in the visitor's language. Until
 * an Arabic text is written the English one is shown, honestly: in its own
 * left-to-right, start-aligned element (so the line-clamp ellipsis lands at
 * the end of the line, not the start) with a small cue that it is English only.
 * Both paths must work: the Arabic text arrives school by school.
 */
export function SchoolProse({
  en,
  ar,
  locale,
  className,
  cueClassName,
  children,
}: {
  en: string | null | undefined;
  ar: string | null | undefined;
  locale: Locale;
  className?: string;
  cueClassName?: string;
  /** What to draw the text with, for a caller that needs more than `<bdi>`. */
  children?: (text: string) => ReactNode;
}) {
  const arabic = ar?.trim();
  const english = en?.trim();
  const draw = children ?? ((text: string) => text);

  if (locale === "ar" && arabic) {
    return (
      <p lang="ar" dir="rtl" className={className}>
        <bdi>{draw(arabic)}</bdi>
      </p>
    );
  }
  if (!english) return null;
  if (locale === "ar") {
    return (
      <>
        <p lang="en" dir="ltr" className={cn("text-start", className)}>
          {draw(english)}
        </p>
        <span className={cn("text-ink-muted block text-xs", cueClassName)}>
          <bdi lang="en">English only</bdi> ·{" "}
          <bdi lang="ar">بالإنجليزية فقط</bdi>
        </span>
      </>
    );
  }
  return (
    <p className={className}>
      <bdi>{draw(english)}</bdi>
    </p>
  );
}
