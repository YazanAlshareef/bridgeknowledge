"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import type { Locale } from "@/lib/locale";

export interface SaveSchoolButtonProps {
  schoolId: string;
  schoolSlug: string;
  signedIn: boolean;
  /** Whether this school is already on the actor's shortlist. */
  initiallySaved: boolean;
  /** The shortlist row id, needed to remove it. Undefined when not saved. */
  shortlistItemId?: string;
  locale?: Locale;
}

/**
 * Save or remove a school from the signed-in user's shortlist.
 *
 * An anonymous visitor is sent to sign in rather than shown a disabled
 * control: the action is real, it just needs an identity to attach to.
 */
export function SaveSchoolButton({
  schoolId,
  schoolSlug,
  signedIn,
  initiallySaved,
  shortlistItemId,
  locale = "en",
}: SaveSchoolButtonProps) {
  const router = useRouter();
  const isAr = locale === "ar";
  const [saved, setSaved] = useState(initiallySaved);
  const [itemId, setItemId] = useState(shortlistItemId);
  const [pending, setPending] = useState(false);

  async function toggle() {
    if (!signedIn) {
      router.push(`/login?next=/schools/${schoolSlug}`);
      return;
    }

    setPending(true);
    try {
      if (saved && itemId) {
        await fetch(`/api/v1/shortlist/${itemId}`, { method: "DELETE" });
        setSaved(false);
        setItemId(undefined);
      } else {
        const response = await fetch("/api/v1/shortlist", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ schoolId }),
        });
        if (response.ok) setSaved(true);
      }
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={saved}
      className="border-border-subtle bg-surface text-ink hover:bg-surface-muted rounded-token inline-flex items-center gap-2 border px-3 py-1.5 text-sm font-medium disabled:opacity-60"
    >
      <span aria-hidden="true">{saved ? "★" : "☆"}</span>
      {saved
        ? isAr
          ? "محفوظ"
          : "Saved"
        : isAr
          ? "احفظ المعهد"
          : "Save school"}
    </button>
  );
}
