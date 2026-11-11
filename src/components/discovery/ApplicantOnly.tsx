import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";
import { direction, type Locale } from "@/lib/locale";

/**
 * A course that only some people can apply for (a university's own pre-sessional)
 * says so in its price note, by the data chat's convention: the note STARTS with
 * "Only for". That first sentence is the restriction. One stable rule, one
 * helper, used on the course page and on the application page.
 */
export function applicantOnlyRestriction(
  note: string | null | undefined,
): string | null {
  const text = note?.trim();
  if (!text || !/^only for\b/i.test(text)) return null;
  const sentence = text.match(/^[^.!?]*[.!?](?=\s|$)/)?.[0];
  return (sentence ?? text).trim();
}

const COPY: Record<Locale, { heading: string; cue: string }> = {
  en: { heading: "Who can apply", cue: "" },
  ar: { heading: "من يحق له التقديم", cue: "بالإنجليزية فقط" },
};

/**
 * The restriction as its OWN visible box (not the grey price note), meant to
 * sit directly above the Apply button. Plain text, never HTML; the sentence is
 * the school's English, so in Arabic it is a left-to-right run with the
 * "English only" cue.
 */
export function ApplicantOnlyNotice({
  note,
  locale,
  className,
}: {
  note: string | null | undefined;
  locale: Locale;
  className?: string;
}) {
  const sentence = applicantOnlyRestriction(note);
  if (!sentence) return null;
  const copy = COPY[locale];
  const arabic = locale === "ar";
  return (
    <div
      role="note"
      data-applicant-only=""
      dir={direction(locale)}
      lang={locale}
      className={cn(
        "border-warning bg-warning-subtle rounded-control flex gap-3 border p-3 text-sm",
        className,
      )}
    >
      <Icon name="info" size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="text-ink font-medium">{copy.heading}</p>
        {arabic ? (
          <>
            <p lang="en" dir="ltr" className="text-ink mt-1 text-start">
              {sentence}
            </p>
            <span className="text-ink-muted block text-xs">
              <bdi lang="en">English only</bdi> ·{" "}
              <bdi lang="ar">{copy.cue}</bdi>
            </span>
          </>
        ) : (
          <p className="text-ink mt-1">
            <bdi>{sentence}</bdi>
          </p>
        )}
      </div>
    </div>
  );
}
