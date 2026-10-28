"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { postJson } from "@/components/admin/agents/post-json";
import { Button, type ButtonVariant } from "@/components/ui/button";

/**
 * One button for every runtime action (pause, resume, cancel, retry, run now,
 * schedule toggle, finding status). It posts a single validated action to
 * `/api/v1/admin/runtime` and then says what the SERVER answered: a failure
 * says nothing changed, and the page is refreshed from the database either
 * way. Hiding or showing this button is presentation only; the server decides
 * who may act.
 */
export function ActionButton({
  label,
  ariaLabel,
  body,
  doneText,
  failedText,
  variant = "secondary",
}: {
  label: string;
  /** Names the thing acted on, so repeated buttons are different buttons. */
  ariaLabel?: string;
  body: Record<string, unknown>;
  doneText: string;
  failedText: string;
  variant?: ButtonVariant;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run() {
    if (pending) return;
    setPending(true);
    setMessage(null);
    const result = await postJson("/api/v1/admin/runtime", body);
    setPending(false);
    setMessage(result.ok ? doneText : failedText);
    router.refresh();
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant={variant}
        loading={pending}
        aria-label={ariaLabel}
        onClick={run}
      >
        {label}
      </Button>
      <span role="status" className={message ? "text-sm" : "sr-only"}>
        {message}
      </span>
    </span>
  );
}
