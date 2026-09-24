import { direction, type Locale } from "@/lib/locale";

export interface LoadingSkeletonProps {
  count?: number;
  locale?: Locale;
}

/**
 * Loading placeholder matching {@link SchoolCard}'s proportions, so the page
 * does not jump when real cards replace it.
 *
 * The pulsing blocks are `aria-hidden`; the one thing announced is the status
 * text via `role="status"`, which is what a screen reader actually needs while
 * content is still loading.
 */
export function LoadingSkeleton({
  count = 6,
  locale = "en",
}: LoadingSkeletonProps) {
  const isAr = locale === "ar";

  return (
    <div dir={direction(locale)} lang={locale} className="w-full">
      <p
        role="status"
        className="text-ink-muted mb-4 flex items-center gap-2 text-sm"
      >
        <span
          aria-hidden="true"
          className="bg-primary inline-block h-2 w-2 animate-pulse rounded-full"
        />
        {isAr ? "جاري تحميل بيانات المعاهد..." : "Loading schools…"}
      </p>

      <div
        aria-hidden="true"
        className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
      >
        {Array.from({ length: count }).map((_, index) => (
          <div
            key={index}
            className="border-border-subtle bg-surface-raised rounded-token-lg animate-pulse overflow-hidden border"
          >
            <div className="bg-surface-muted aspect-[3/2] w-full" />
            <div className="p-5">
              <div className="bg-surface-muted h-3 w-1/3 rounded" />
              <div className="bg-surface-muted mt-3 h-5 w-3/4 rounded" />
              <div className="mt-3 space-y-2">
                <div className="bg-surface-muted h-3 w-full rounded" />
                <div className="bg-surface-muted h-3 w-4/5 rounded" />
              </div>
              <div className="border-border-subtle mt-4 flex items-end justify-between border-t pt-4">
                <div>
                  <div className="bg-surface-muted h-3 w-10 rounded" />
                  <div className="bg-surface-muted mt-1 h-5 w-20 rounded" />
                </div>
                <div className="bg-surface-muted rounded-token h-10 w-24" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
