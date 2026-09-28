import { Button } from "@/components/ui/button";
import { direction, type Locale } from "@/lib/locale";

export interface ErrorStateProps {
  locale?: Locale;
  title?: string;
  errorMessage?: string;
  onRetry?: () => void;
  retryButtonLabel?: string;
}

/**
 * Shown when the discovery API request fails.
 *
 * `role="alert"` so assistive technology announces the failure immediately
 * rather than only on next focus, matching how a loading state uses
 * `role="status"`.
 */
export function ErrorState({
  locale = "en",
  title,
  errorMessage,
  onRetry,
  retryButtonLabel,
}: ErrorStateProps) {
  const isAr = locale === "ar";

  const defaultTitle = isAr
    ? "ما قدرنا نحمّل بيانات المعاهد"
    : "Unable to load schools";
  const defaultRetryLabel = isAr ? "إعادة المحاولة" : "Try again";

  return (
    <div
      dir={direction(locale)}
      lang={locale}
      role="alert"
      className="rounded-token-lg border-danger/30 bg-danger/10 my-8 border p-8 text-center sm:p-12"
    >
      <h3 className="text-danger text-lg font-semibold">
        {title ?? defaultTitle}
      </h3>
      {errorMessage && (
        // Full `text-danger`, not a faded `/90`: against the tinted
        // `bg-danger/10` card behind it, the faded version measures 4.7:1 —
        // technically over WCAG AA's 4.5:1 for this text size, but too thin a
        // margin for a tone that will vary with whatever the identity
        // decision in docs/DESIGN_SYSTEM.md eventually sets `--bk-danger` to.
        <p className="text-danger mx-auto mt-2 max-w-md font-mono text-sm">
          {errorMessage}
        </p>
      )}
      {onRetry && (
        <div className="mt-6">
          <Button type="button" variant="secondary" onClick={onRetry}>
            {retryButtonLabel ?? defaultRetryLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
