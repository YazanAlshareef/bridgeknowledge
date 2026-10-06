"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { DISCOVERY_COPY } from "./search-copy";

export interface SaveSchoolButtonProps {
  schoolId: string;
  schoolName: string;
  signedIn: boolean;
  /** Whether this school is already on the actor's shortlist. */
  initiallySaved: boolean;
  /**
   * The shortlist rows for this school, needed to remove it (a school saved
   * once for itself and once for a course has two). Empty when not saved.
   */
  shortlistItemIds?: readonly string[];
  /** Where to come back to after signing in: an internal path with its query. */
  returnTo: string;
  locale?: Locale;
  /** `icon` is the 44px heart on a card; `labelled` is the page-level button. */
  variant?: "icon" | "labelled";
  /** Draw it for an ink band (the school page's header) rather than paper. */
  onBand?: boolean;
  className?: string;
}

const SHORTLIST = "/api/v1/shortlist";

/** The row ids the server holds for one school, from the shortlist itself. */
async function lookupItemIds(schoolId: string): Promise<string[]> {
  const response = await fetch(SHORTLIST, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) return [];
  const body = (await response.json()) as {
    data?: Array<{ id: string; school: { id: string } }>;
  };
  return (body.data ?? [])
    .filter((entry) => entry.school.id === schoolId)
    .map((entry) => entry.id);
}

const ITEM_BASE =
  "ease-standard inline-flex items-center justify-center border transition-colors duration-120";
const ON_PAPER = "text-ink hover:bg-surface-sunken";
// On an ink band: light text and a light edge on the band itself, so the
// button does not become a white block that outshouts the page's one action.
const ON_BAND =
  "text-band-ink border-band-muted hover:bg-band-line bg-transparent";

/**
 * Save or remove a school from the signed-in user's shortlist.
 *
 * Optimistic: the heart flips at once and is reconciled with the server's
 * answer, and rolled back (with a toast that says so) if the request fails.
 * The server is the truth for the row ids: a save returns no id, so the
 * shortlist is read back to learn it, which is what lets the NEXT click remove
 * the school. (The first version stored no id after a save, so save then
 * unsave posted a second save and the school could not be removed.)
 *
 * While a request is in flight further clicks are ignored (`aria-disabled`,
 * not `disabled`, so focus stays on the button). A signed-out visitor gets a
 * real link to sign in, which returns to `returnTo`.
 *
 * `router.refresh()` after each change keeps the header's saved count honest.
 */
export function SaveSchoolButton({
  schoolId,
  schoolName,
  signedIn,
  initiallySaved,
  shortlistItemIds = [],
  returnTo,
  locale = "en",
  variant = "labelled",
  onBand = false,
  className,
}: SaveSchoolButtonProps) {
  const router = useRouter();
  const { toast } = useToast();
  const copy = DISCOVERY_COPY[locale];

  const serverKey = `${initiallySaved}|${shortlistItemIds.join(",")}`;
  const [seenKey, setSeenKey] = useState(serverKey);
  const [saved, setSaved] = useState(initiallySaved);
  const [itemIds, setItemIds] = useState<readonly string[]>(shortlistItemIds);
  const [pending, setPending] = useState(false);

  // When the server's own answer changes (after `router.refresh()`, or a
  // different page of results), follow it. Adjusted during render, not in an
  // effect, so there is no frame of the stale heart.
  if (serverKey !== seenKey && !pending) {
    setSeenKey(serverKey);
    setSaved(initiallySaved);
    setItemIds(shortlistItemIds);
  }

  const tone = onBand ? ON_BAND : ON_PAPER;
  const className44 =
    variant === "icon"
      ? cn(
          ITEM_BASE,
          tone,
          !onBand && "border-line bg-surface",
          "size-11 rounded-full",
          className,
        )
      : cn(
          ITEM_BASE,
          tone,
          !onBand && "border-line-strong bg-surface",
          "rounded-control h-11 gap-2 px-4 text-sm font-medium",
          className,
        );

  if (!signedIn) {
    const href = `/login?next=${encodeURIComponent(returnTo)}`;
    return variant === "icon" ? (
      <Link
        href={href}
        aria-label={copy.card.signInToSave(schoolName)}
        className={className44}
      >
        <Icon name="heart" />
      </Link>
    ) : (
      <Link href={href} className={className44}>
        <Icon name="heart" size={18} />
        {copy.save.saveLabel}
      </Link>
    );
  }

  async function toggle() {
    if (pending) return;
    setPending(true);
    const wasSaved = saved;
    setSaved(!wasSaved);

    try {
      if (wasSaved) {
        const ids =
          itemIds.length > 0 ? itemIds : await lookupItemIds(schoolId);
        for (const id of ids) {
          const response = await fetch(`${SHORTLIST}/${id}`, {
            method: "DELETE",
          });
          if (!response.ok) throw new Error(`remove ${response.status}`);
        }
        setItemIds([]);
        toast({ message: copy.save.removedToast });
      } else {
        const response = await fetch(SHORTLIST, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ schoolId }),
        });
        if (response.status === 401) {
          // The session ended since the page was drawn.
          router.push(`/login?next=${encodeURIComponent(returnTo)}`);
          setSaved(wasSaved);
          return;
        }
        if (!response.ok) throw new Error(`save ${response.status}`);
        // A save returns no row id; read the shortlist back to learn it.
        setItemIds(await lookupItemIds(schoolId).catch(() => []));
        toast({ message: copy.save.savedToast });
      }
      router.refresh();
    } catch {
      setSaved(wasSaved);
      toast({ message: copy.save.failedToast, tone: "danger" });
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={saved}
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
      aria-label={variant === "icon" ? copy.card.save(schoolName) : undefined}
      className={className44}
    >
      <Icon
        name="heart"
        size={variant === "icon" ? 20 : 18}
        className={cn(
          saved && "fill-current",
          saved && (onBand ? "text-band-accent" : "text-accent"),
        )}
      />
      {/* A constant name: the heart and aria-pressed say whether it is on. A
          label that also changed ("Saved") would be announced twice over. */}
      {variant === "labelled" && copy.save.saveLabel}
    </button>
  );
}
