"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import type { Locale } from "@/lib/locale";
import type { AiExecutionStatus } from "@/server/domain/ai-agents";

import { AGENTS_COPY } from "./agents-copy";
import { postJson } from "./post-json";

type Asking = "cancel" | "retry" | null;

/**
 * Ask a running execution to stop, or queue a new attempt of a failed one.
 *
 * Cancel says what really happened: `cancelled` only when it had not started;
 * otherwise "requested", because the agent still has to acknowledge it.
 */
export function ExecutionActions({
  executionId,
  status,
  cancelRequested,
  canRetry,
  locale,
}: {
  executionId: string;
  status: AiExecutionStatus;
  cancelRequested: boolean;
  /** Failed, and attempts remain. The server checks it again. */
  canRetry: boolean;
  locale: Locale;
}) {
  const copy = AGENTS_COPY[locale].execution;
  const router = useRouter();
  const [asking, setAsking] = useState<Asking>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);

  const canCancel =
    (status === "queued" ||
      status === "running" ||
      status === "waiting_approval") &&
    !cancelRequested;
  if (!canCancel && !canRetry) return null;

  async function confirm() {
    if (pending || !asking) return;
    setPending(true);
    setMessage(null);
    if (asking === "cancel") {
      const result = await postJson<{
        outcome: "cancelled" | "cancel_requested" | "already_requested";
      }>(`/api/v1/admin/agent-executions/${executionId}/cancel`);
      setPending(false);
      setAsking(null);
      if (!result.ok) return setMessage({ text: copy.failed, failed: true });
      const text =
        result.data.outcome === "cancelled"
          ? copy.cancelDone
          : result.data.outcome === "cancel_requested"
            ? copy.cancelAsked
            : copy.cancelAlready;
      setMessage({ text, failed: false });
      router.refresh();
      return;
    }
    const result = await postJson<{ executionId: string }>(
      `/api/v1/admin/agent-executions/${executionId}/retry`,
    );
    setPending(false);
    setAsking(null);
    if (!result.ok) return setMessage({ text: copy.failed, failed: true });
    router.push(`/admin/agents/executions/${result.data.executionId}`);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        {canCancel && (
          <Button variant="secondary" onClick={() => setAsking("cancel")}>
            {copy.cancel}
          </Button>
        )}
        {canRetry && (
          <Button variant="secondary" onClick={() => setAsking("retry")}>
            {copy.retry}
          </Button>
        )}
      </div>

      <p
        role="status"
        className={
          message ? "text-ink mt-3 flex items-start gap-2 text-sm" : "sr-only"
        }
      >
        {message && (
          <>
            <Icon
              name={message.failed ? "alert-triangle" : "info"}
              size={18}
              className={
                message.failed
                  ? "text-danger mt-0.5 shrink-0"
                  : "text-accent mt-0.5 shrink-0"
              }
            />
            <span>{message.text}</span>
          </>
        )}
      </p>

      <Dialog
        open={asking !== null}
        onClose={() => !pending && setAsking(null)}
        locale={locale}
        title={asking === "retry" ? copy.retryTitle : copy.cancelTitle}
        description={asking === "retry" ? copy.retryBody : copy.cancelBody}
      >
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Button variant="ghost" onClick={() => setAsking(null)}>
            {copy.close}
          </Button>
          <Button onClick={confirm} loading={pending}>
            {pending ? copy.saving : copy.confirm}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
