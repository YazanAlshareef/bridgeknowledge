"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { IconButton } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/locale";

import { DISCOVERY_COPY } from "./search-copy";
import { lookupItemIds, SHORTLIST } from "./shortlist-client";

/**
 * Take one school off the comparison, which is the same act as un-saving it:
 * every shortlist row the server holds for the school is deleted through the
 * existing `DELETE /api/v1/shortlist/{id}`, and the page is then refreshed
 * from the server so what is drawn is what is stored.
 *
 * Words are `DISCOVERY_COPY`'s (the label the save heart already uses for a
 * saved school, and its two toasts). A failed request changes nothing and
 * says so. While one is in flight further presses are ignored (`aria-disabled`,
 * not `disabled`, so keyboard focus stays on the button). After a removal
 * focus moves to the page heading, because the button is about to leave the
 * page and focus would otherwise fall back to the top of the document.
 */
export function RemoveSchoolButton({
  schoolId,
  schoolName,
  locale = "en",
  focusId,
}: {
  schoolId: string;
  schoolName: string;
  locale?: Locale;
  /** The element to focus once the school is gone (the page's heading). */
  focusId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const copy = DISCOVERY_COPY[locale];
  const [pending, setPending] = useState(false);

  async function remove() {
    if (pending) return;
    setPending(true);
    try {
      const ids = await lookupItemIds(schoolId, { strict: true });
      for (const id of ids) {
        const response = await fetch(`${SHORTLIST}/${id}`, {
          method: "DELETE",
        });
        if (!response.ok) throw new Error(`remove ${response.status}`);
      }
      if (focusId) document.getElementById(focusId)?.focus();
      toast({ message: copy.save.removedToast });
      router.refresh();
    } catch {
      toast({ message: copy.save.failedToast, tone: "danger" });
    } finally {
      setPending(false);
    }
  }

  return (
    <IconButton
      icon="x"
      variant="ghost"
      size="sm"
      label={copy.card.saved(schoolName)}
      onClick={remove}
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
    />
  );
}
