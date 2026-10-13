"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { postJson } from "@/components/admin/agents/post-json";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import {
  PRICE_LIMITS,
  type PriceProposalStatus,
} from "@/server/domain/pricing";

import { PRICING_COPY } from "./pricing-copy";

type Action = "approve" | "reject" | "apply" | "withdraw";

/**
 * The steps a proposal can take next, as buttons. Which buttons show is only
 * presentation: the server checks the administrator, the order of steps, and
 * (at apply) that the price is still what it was when proposed.
 */
export function ProposalActions({
  id,
  courseName,
  status,
  large,
  locale,
}: {
  id: string;
  courseName: string;
  status: PriceProposalStatus;
  large: boolean;
  locale: Locale;
}) {
  const copy = PRICING_COPY[locale];
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<Action | null>(null);
  const [message, setMessage] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  // The pressed button disappears when the proposal reaches a final state:
  // move focus to the result so it is not lost.
  useEffect(() => {
    if (message) statusRef.current?.focus();
  }, [message]);

  async function run(action: Action) {
    if (pending) return;
    if (
      action === "approve" &&
      large &&
      note.trim().length < PRICE_LIMITS.reasonMin
    ) {
      setMessage({ text: copy.noteHint, failed: true });
      return;
    }
    setPending(action);
    setMessage(null);
    const result = await postJson(`/api/v1/admin/price-proposals/${id}`, {
      action,
      note: note.trim() || null,
    });
    setPending(null);
    if (!result.ok) {
      setMessage({
        // A conflict on apply means the price moved first.
        text:
          action === "apply" && result.status === 409
            ? copy.staleNote
            : copy.actionFailed,
        failed: true,
      });
      router.refresh();
      return;
    }
    setMessage({ text: copy.done[action], failed: false });
    router.refresh();
  }

  const statusLine = (
    <p role="status" tabIndex={-1} ref={statusRef} className="text-sm">
      {message?.text}
    </p>
  );
  if (status !== "proposed" && status !== "approved") {
    return <div className="mt-3">{statusLine}</div>;
  }

  return (
    <div className="mt-3">
      {status === "proposed" && (
        <Textarea
          label={copy.note}
          name={`note-${id}`}
          rows={2}
          maxLength={PRICE_LIMITS.note}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          hint={large ? copy.large : copy.noteHint}
        />
      )}
      {status === "approved" && (
        <p className="text-ink-muted text-sm">{copy.applyNote}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {status === "proposed" && (
          <>
            <Button
              type="button"
              size="sm"
              loading={pending === "approve"}
              aria-label={`${copy.approve}: ${courseName}`}
              onClick={() => run("approve")}
            >
              {copy.approve}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={pending === "reject"}
              aria-label={`${copy.reject}: ${courseName}`}
              onClick={() => run("reject")}
            >
              {copy.reject}
            </Button>
          </>
        )}
        {status === "approved" && (
          <Button
            type="button"
            size="sm"
            loading={pending === "apply"}
            aria-label={`${copy.apply}: ${courseName}`}
            onClick={() => run("apply")}
          >
            {copy.apply}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          loading={pending === "withdraw"}
          aria-label={`${copy.withdraw}: ${courseName}`}
          onClick={() => run("withdraw")}
        >
          {copy.withdraw}
        </Button>
      </div>
      <div className="mt-2">{statusLine}</div>
    </div>
  );
}
