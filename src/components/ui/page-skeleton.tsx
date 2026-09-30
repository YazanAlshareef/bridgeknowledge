import type { Locale } from "@/lib/locale";

import { Container } from "./container";
import { SITE_COPY } from "./site-copy";
import { Skeleton, SkeletonText } from "./skeleton";
import { VisuallyHidden } from "./visually-hidden";

/** A card-shaped placeholder: a 3:2 picture, a few lines, a price and a button. */
function CardSkeleton() {
  return (
    <div
      data-skeleton-card
      aria-hidden="true"
      className="border-line bg-surface rounded-card overflow-hidden border"
    >
      <div className="bg-line aspect-[3/2] w-full animate-pulse motion-reduce:animate-none" />
      <div className="space-y-3 p-5">
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-5 w-3/4" />
        <SkeletonText lines={2} />
        <div className="border-line flex items-end justify-between border-t pt-4">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
    </div>
  );
}

/**
 * The loading state of a generic page: a heading bar and three cards.
 *
 * It renders its own `<main id="main">` because it replaces the page, and the
 * skip link's target must exist even while the page is still loading. The
 * bars are `aria-hidden`; what a screen reader gets is one polite status.
 */
export function PageSkeleton({ locale }: { locale: Locale }) {
  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <div role="status" aria-busy="true">
          <VisuallyHidden>{SITE_COPY[locale].loading}</VisuallyHidden>
          <Skeleton className="h-9 w-2/3 max-w-md" />
          <SkeletonText lines={2} className="mt-4 max-w-2xl" />
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <CardSkeleton key={index} />
            ))}
          </div>
        </div>
      </Container>
    </main>
  );
}

/** The loading state of the school results: a filter column and six cards. */
export function ResultsSkeleton({ locale }: { locale: Locale }) {
  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <div role="status" aria-busy="true">
          <VisuallyHidden>{SITE_COPY[locale].loading}</VisuallyHidden>
          <Skeleton className="h-9 w-1/2 max-w-sm" />
          <SkeletonText lines={1} className="mt-4 max-w-xl" />
          <div className="mt-8 grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <div
              data-skeleton-filters
              aria-hidden="true"
              className="hidden space-y-6 lg:block"
            >
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="space-y-3">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, index) => (
                <CardSkeleton key={index} />
              ))}
            </div>
          </div>
        </div>
      </Container>
    </main>
  );
}
