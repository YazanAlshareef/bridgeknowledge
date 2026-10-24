import type { Locale } from "@/lib/locale";
import { cn } from "@/lib/cn";

import { FORM_COPY } from "./form-copy";

/**
 * The one line that opens a form and says how to read it: a field is
 * required unless it says "(optional)" (D-0058). Server-safe.
 */
export function FormNote({
  locale,
  className,
}: {
  locale: Locale;
  className?: string;
}) {
  return (
    <p className={cn("text-ink-muted text-sm", className)}>
      {FORM_COPY[locale].note}
    </p>
  );
}
