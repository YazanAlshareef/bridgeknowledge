import { Badge } from "@/components/ui/badge";
import type { Locale } from "@/lib/locale";

import { APPLICATION_COPY } from "./application-copy";

/**
 * "2 new messages" on an application card, or nothing. An accent badge, and always the phrase in words, so it never depends on colour
 * alone.
 */
export function UnreadBadge({
  count,
  locale,
}: {
  count: number;
  locale: Locale;
}) {
  if (count <= 0) return null;
  return (
    <Badge tone="accent" className="font-semibold">
      {APPLICATION_COPY[locale].newMessages(count)}
    </Badge>
  );
}
