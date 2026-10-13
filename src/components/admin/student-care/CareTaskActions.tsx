"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { postJson } from "@/components/admin/agents/post-json";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import { CARE_LIMITS } from "@/server/domain/student-care";

import { CARE_COPY } from "./care-copy";

type Action = "done" | "dismiss";

/**
 * Close an open care task. Which buttons show is presentation only: the server
 * checks the administrator and that the task is still open. Closing sends
 * nothing to the student, and the message below says so after the server
 * answers, not before.
 */
export function CareTaskActions({
  id,
  label,
  open,
  locale,
}: {
  id: string;
  /** Names the task, so repeated buttons are different buttons. */
  label: string;
  /** Once closed the buttons go, but the confirmation stays where it was announced. */
  open: boolean;
  locale: Locale;
}) {
  const copy = CARE_COPY[locale];
  const router = useRouter();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<Action | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  // The button that was pressed disappears on close; move focus to the result.
  useEffect(() => {
    if (message) statusRef.current?.focus();
  }, [message]);

  async function run(action: Action) {
    if (pending) return;
    setPending(action);
    setMessage(null);
    const result = await postJson(`/api/v1/admin/care-tasks/${id}`, {
      action,
      note: note.trim() || null,
    });
    setPending(null);
    setMessage(result.ok ? copy.done[action] : copy.actionFailed);
    router.refresh();
  }

  const status = (
    <p role="status" tabIndex={-1} ref={statusRef} className="text-sm">
      {message}
    </p>
  );
  if (!open) return <div className="mt-3">{status}</div>;

  return (
    <div className="mt-3">
      <Textarea
        label={copy.note}
        name={`note-${id}`}
        rows={2}
        maxLength={CARE_LIMITS.note}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        hint={copy.noteHint}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          loading={pending === "done"}
          aria-label={`${copy.markDone}: ${label}`}
          onClick={() => run("done")}
        >
          {copy.markDone}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          loading={pending === "dismiss"}
          aria-label={`${copy.dismiss}: ${label}`}
          onClick={() => run("dismiss")}
        >
          {copy.dismiss}
        </Button>
      </div>
      <div className="mt-2">{status}</div>
    </div>
  );
}
