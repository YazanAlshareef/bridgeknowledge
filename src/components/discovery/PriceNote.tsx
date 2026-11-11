import { cn } from "@/lib/cn";
import { direction, type Locale } from "@/lib/locale";

const LABEL: Record<Locale, string> = {
  en: "Note from the school's price list",
  ar: "ملاحظة من قائمة أسعار المعهد",
};
const MORE: Record<Locale, string> = { en: "more", ar: "المزيد" };

/** A card shows this many characters before "more". */
export const PRICE_NOTE_CARD_CHARS = 140;

/**
 * The school's own price note, as plain React text (never HTML) inside `<bdi>`:
 * it is stored in English and must not take the page's direction. The label is
 * translated, the note is not.
 *
 * `full` is always visible (course page, above the quote and Apply: an
 * applicant-only programme must say so before the button). `card` is a short
 * line that opens in place with a native `<details>`, so it needs no script.
 */
export function PriceNote({
  note,
  locale,
  variant = "full",
  className,
}: {
  note: string | null | undefined;
  locale: Locale;
  variant?: "full" | "card" | "band";
  className?: string;
}) {
  const text = note?.trim();
  if (!text) return null;

  const body = <bdi>{text}</bdi>;
  const tone = variant === "band" ? "text-band-muted" : "text-ink-muted";

  if (variant === "card") {
    const long = text.length > PRICE_NOTE_CARD_CHARS;
    return (
      <div
        dir={direction(locale)}
        lang={locale}
        data-price-note="card"
        className={cn("text-sm", tone, className)}
      >
        {long ? (
          <details>
            <summary>
              <bdi>{`${text.slice(0, PRICE_NOTE_CARD_CHARS).trimEnd()}… `}</bdi>
              <span className="text-ink underline">{MORE[locale]}</span>
            </summary>
            <p className="mt-1">{body}</p>
          </details>
        ) : (
          <p>{body}</p>
        )}
      </div>
    );
  }

  return (
    <div
      dir={direction(locale)}
      lang={locale}
      data-price-note={variant}
      className={cn("text-sm", className)}
    >
      <p
        className={cn(
          "font-medium",
          variant === "band" ? "text-band-ink" : "text-ink",
        )}
      >
        {LABEL[locale]}
      </p>
      <p className={cn("mt-1 leading-relaxed", tone)}>{body}</p>
    </div>
  );
}
