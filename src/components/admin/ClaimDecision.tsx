"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/locale";

export interface ClaimDecisionProps {
  claimId: string;
  /** The claimed school and the claiming account, named in the confirm step. */
  school: string;
  claimant: string;
  locale: Locale;
  /** The page heading's id: focus goes there once a decision has been made. */
  headingId: string;
  labels: {
    approve: string;
    reject: string;
    saving: string;
    failed: string;
    cancel: string;
    approveTitle: string;
    approveBody: string;
    rejectTitle: string;
    rejectBody: string;
    schoolLabel: string;
    accountLabel: string;
    /** Said once the decision is saved, with the school already in it. */
    approvedMessage: string;
    rejectedMessage: string;
  };
}

type Decision = "approve" | "reject";

/**
 * Approve or reject one school claim, after a confirm step.
 *
 * Approving lets an account see a school's applicants' passports and finances
 * and answer them, and the queue lists only pending claims, so a decision
 * leaves the page it was made on: one click on a stack of identical cards was
 * too easy to get wrong. Both buttons therefore open a `Dialog` that names the
 * school and the claimant, and only its confirm button sends the decision. The
 * card's buttons are named with the school (`Approve: Bayfront ...`) so five
 * claims are five different buttons to a screen reader.
 *
 * Cancelling returns focus to the button that opened it. A saved decision
 * closes the dialog first (a toast behind an open modal is inert), then says
 * what happened in the polite toast region and moves focus to the page heading,
 * because the card the focus was on is about to leave. The page is refreshed
 * from the server afterwards, so the list shows what was actually stored. A
 * failure keeps the dialog open and says so inside it.
 */
export function ClaimDecision({
  claimId,
  school,
  claimant,
  locale,
  headingId,
  labels,
}: ClaimDecisionProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [asking, setAsking] = useState<Decision | null>(null);
  // The last decision asked about, kept while the dialog animates shut.
  const [decision, setDecision] = useState<Decision>("approve");
  const [pending, setPending] = useState(false);
  // A saved decision's announcement, held until the dialog has really closed.
  const announcement = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // While the modal dialog is open the rest of the page is inert: focus cannot
  // move into it and a toast behind it is not announced. So a saved decision
  // waits for the dialog to be REALLY closed (its exit has played: `onClosed`),
  // then moves focus to the heading and speaks. A refresh can remove this whole
  // card while the dialog is still on its way out (the approved claim leaves
  // the queue), and then nothing is left to call `onClosed`: unmounting says it
  // instead, one tick later, when the dialog has been taken off the page.
  const announce = useRef(() => {});
  useEffect(() => {
    announce.current = () => {
      const message = announcement.current;
      if (message === null) return;
      announcement.current = null;
      document.getElementById(headingId)?.focus();
      toast({ message });
    };
  });
  useEffect(
    () => () => {
      if (announcement.current !== null) {
        const say = announce.current;
        setTimeout(say, 0);
      }
    },
    [],
  );

  function ask(next: Decision) {
    setDecision(next);
    setAsking(next);
  }

  function close() {
    if (pending) return;
    setAsking(null);
    setError(null);
  }

  async function confirm() {
    if (pending || !asking) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/school-claims/${claimId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision: asking }),
      });
      if (!response.ok) {
        setError(labels.failed);
        return;
      }
      announcement.current =
        asking === "approve" ? labels.approvedMessage : labels.rejectedMessage;
      setAsking(null);
      router.refresh();
    } catch {
      setError(labels.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="secondary"
        aria-label={`${labels.approve}: ${school}`}
        onClick={() => ask("approve")}
      >
        {labels.approve}
      </Button>
      <Button
        variant="secondary"
        aria-label={`${labels.reject}: ${school}`}
        onClick={() => ask("reject")}
      >
        {labels.reject}
      </Button>

      <Dialog
        open={asking !== null}
        onClose={close}
        onClosed={() => announce.current()}
        locale={locale}
        title={
          decision === "approve" ? labels.approveTitle : labels.rejectTitle
        }
        description={
          decision === "approve" ? labels.approveBody : labels.rejectBody
        }
      >
        <dl className="border-line grid gap-3 border-y py-4 text-sm">
          <div>
            <dt className="text-ink-muted">{labels.schoolLabel}</dt>
            <dd className="text-ink mt-0.5 font-medium">
              <bdi>{school}</bdi>
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">{labels.accountLabel}</dt>
            <dd className="text-ink mt-0.5 font-medium break-all">
              <bdi>{claimant}</bdi>
            </dd>
          </div>
        </dl>

        {error && (
          <p
            role="alert"
            className="text-ink mt-4 flex items-start gap-2 text-sm"
          >
            <Icon
              name="alert-triangle"
              size={18}
              className="text-danger mt-0.5 shrink-0"
            />
            <span>{error}</span>
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Button variant="ghost" onClick={close}>
            {labels.cancel}
          </Button>
          <Button onClick={confirm} loading={pending}>
            {pending
              ? labels.saving
              : decision === "approve"
                ? labels.approve
                : labels.reject}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
