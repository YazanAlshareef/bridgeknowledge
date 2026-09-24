import { Button } from "@/components/ui/button";
import { direction, type Locale } from "@/lib/locale";

export interface EmptyStateProps {
  locale?: Locale;
  title?: string;
  description?: string;
  onResetFilters?: () => void;
  resetButtonLabel?: string;
}

/** Shown when a search returns zero schools. No icon: a heading and a way out. */
export function EmptyState({
  locale = "en",
  title,
  description,
  onResetFilters,
  resetButtonLabel,
}: EmptyStateProps) {
  const isAr = locale === "ar";

  const defaultTitle = isAr
    ? "لم يتم العثور على معاهد تطابق معايير البحث"
    : "No schools found matching your search";
  const defaultDescription = isAr
    ? "جرب توسيع نطاق البحث أو إزالة بعض الفلاتر لعرض المزيد من المعاهد."
    : "Try broadening your criteria or resetting your filters.";
  const defaultResetLabel = isAr ? "إعادة ضبط الفلاتر" : "Reset filters";

  return (
    <div
      dir={direction(locale)}
      lang={locale}
      className="border-border-subtle bg-surface-muted rounded-token-lg my-8 border p-8 text-center sm:p-12"
    >
      <h3 className="text-ink text-lg font-semibold">
        {title ?? defaultTitle}
      </h3>
      <p className="text-ink-muted mx-auto mt-2 max-w-md text-sm leading-relaxed">
        {description ?? defaultDescription}
      </p>
      {onResetFilters && (
        <div className="mt-6">
          <Button type="button" variant="secondary" onClick={onResetFilters}>
            {resetButtonLabel ?? defaultResetLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
