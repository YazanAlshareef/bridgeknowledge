"use client";

import { IconButton } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/locale";

import { APPLICATION_COPY } from "./application-copy";

/**
 * Copies an application's reference to the clipboard and says so in a toast.
 *
 * It sits above the card's stretched link (`relative z-10`) so a click copies
 * and does not open the application. A refusal (the clipboard API needs a
 * secure page and, in some browsers, a permission) is a toast too, and a
 * `danger` one stays until dismissed: the reference is still on the card to be
 * selected by hand.
 */
export function CopyReferenceButton({
  reference,
  locale,
}: {
  reference: string;
  locale: Locale;
}) {
  const { toast } = useToast();
  const copy = APPLICATION_COPY[locale];

  async function copyIt() {
    try {
      await navigator.clipboard.writeText(reference);
      toast({ message: copy.referenceCopied, tone: "success" });
    } catch {
      toast({ message: copy.copyFailed, tone: "danger" });
    }
  }

  return (
    <IconButton
      icon="copy"
      size="sm"
      label={copy.copyReference(reference)}
      className="relative z-10"
      onClick={copyIt}
    />
  );
}
