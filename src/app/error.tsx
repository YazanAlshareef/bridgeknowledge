"use client";

import { ErrorNotice } from "@/components/ui/error-notice";

/**
 * A page failed, but the layout around it did not: the header and footer
 * stay, and this takes the page's place.
 */
export default function PageError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <ErrorNotice digest={error.digest} onRetry={retry} />;
}
