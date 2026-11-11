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

  const tone = variant === "band" ? "text-band-muted" : "text-ink-muted";
  const arabic = locale === "ar";
  // The note is the school's English text. On an Arabic page it is its own
  // left-to-right, start-aligned run marked lang="en" (like SchoolProse), with
  // a cue; inside `<bdi>` on an English page.
  const run = (value: string) =>
    arabic ? (
      <span lang="en" dir="ltr" className="text-start">
        {value}
      </span>
    ) : (
      <bdi>{value}</bdi>
    );
  const block = (value: string, extra?: string) =>
    arabic ? (
      <p lang="en" dir="ltr" className={cn("text-start", extra)}>
        {value}
      </p>
    ) : (
      <p className={extra}>
        <bdi>{value}</bdi>
      </p>
    );
  const cue = arabic && (
    <span className="block text-xs">
      <bdi lang="en">English only</bdi> · <bdi lang="ar">بالإنجليزية فقط</bdi>
    </span>
  );

  if (variant === "card") {
    // Cut by code points: slice() can end inside a surrogate pair (emoji).
    const points = Array.from(text);
    const long = points.length > PRICE_NOTE_CARD_CHARS;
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
              {run(
                `${points.slice(0, PRICE_NOTE_CARD_CHARS).join("").trimEnd()}… `,
              )}
              <span className="text-ink underline">{MORE[locale]}</span>
            </summary>
            {block(text, "mt-1")}
          </details>
        ) : (
          block(text)
        )}
        {cue}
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
      {block(text, cn("mt-1 leading-relaxed", tone))}
      {cue && <span className={cn("block text-xs", tone)}>{cue}</span>}
    </div>
  );
}
