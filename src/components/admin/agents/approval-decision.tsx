"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/locale";

import { AGENTS_COPY } from "./agents-copy";
import { postJson } from "./post-json";

type Decision = "approve" | "reject";

/**
 * Approve or reject one agent action, after a confirm step that shows what the
 * agent is about to do. Same shape as the school-claim decision (a toast behind
 * an open modal is inert, so a saved decision is announced once the dialog has
 * really closed). The server decides again: this only sends the request.
 */
export function ApprovalDecision({
  approvalId,
  agentName,
  actionKey,
  description,
  expired,
  locale,
}: {
  approvalId: string;
  agentName: string;
  actionKey: string;
  description: string;
  /** Past its expiry: it can be rejected, not approved. */
  expired: boolean;
  locale: Locale;
}) {
  const copy = AGENTS_COPY[locale].approvals;
  const router = useRouter();
  const { toast } = useToast();
  const [asking, setAsking] = useState<Decision | null>(null);
  const [decision, setDecision] = useState<Decision>("approve");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const announcement = useRef<string | null>(null);

  const announce = useRef(() => {});
  useEffect(() => {
    announce.current = () => {
      const message = announcement.current;
      if (message === null) return;
      announcement.current = null;
      toast({ message });
    };
  });
  // The card can leave the page (the queue refreshes) while the dialog is still
  // closing; unmounting then says it instead.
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
    setNote("");
    setError(null);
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
    const result = await postJson(
      `/api/v1/admin/agent-approvals/${approvalId}`,
      { decision: asking, ...(note.trim() ? { note: note.trim() } : {}) },
    );
    setPending(false);
    if (!result.ok) {
      setError(copy.failed);
      return;
    }
    announcement.current = asking === "approve" ? copy.approved : copy.rejected;
    setAsking(null);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="secondary"
        disabled={expired}
        aria-label={`${copy.approve}: ${agentName}, ${actionKey}`}
        onClick={() => ask("approve")}
      >
        {copy.approve}
      </Button>
      <Button
        variant="secondary"
        aria-label={`${copy.reject}: ${agentName}, ${actionKey}`}
        onClick={() => ask("reject")}
      >
        {copy.reject}
      </Button>

      <Dialog
        open={asking !== null}
        onClose={close}
        onClosed={() => announce.current()}
        locale={locale}
        title={decision === "approve" ? copy.approveTitle : copy.rejectTitle}
        description={
          decision === "approve" ? copy.approveBody : copy.rejectBody
        }
      >
        <dl className="border-line grid gap-3 border-y py-4 text-sm">
          <div>
            <dt className="text-ink-muted">
              {AGENTS_COPY[locale].execution.agent}
            </dt>
            <dd className="text-ink mt-0.5 font-medium">
              <bdi>{agentName}</bdi>
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">{copy.action}</dt>
            <dd className="text-ink mt-0.5 font-mono text-xs break-all">
              <bdi dir="ltr">{actionKey}</bdi>
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">
              {AGENTS_COPY[locale].execution.description}
            </dt>
            <dd className="text-ink mt-0.5 break-words">
              <bdi>{description}</bdi>
            </dd>
          </div>
        </dl>

        <Textarea
          label={copy.note}
          hint={copy.noteHint}
          value={note}
          maxLength={500}
          rows={3}
          wrapperClassName="mt-4"
          onChange={(event) => setNote(event.target.value)}
        />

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
            {copy.cancel}
          </Button>
          <Button onClick={confirm} loading={pending}>
            {pending
              ? copy.saving
              : decision === "approve"
                ? copy.approve
                : copy.reject}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
