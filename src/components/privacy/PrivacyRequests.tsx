"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button, buttonClassName } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { Locale } from "@/lib/locale";
import type { DataRequestType } from "@/server/domain/enums";

import { PRIVACY_COPY } from "./privacy-copy";

/** The destructive choice in the confirm dialog: outlined in the danger colour. */
const DANGER_BUTTON_CLASS =
  "rounded-control inline-flex h-11 items-center justify-center border border-danger bg-surface px-5 text-sm font-medium text-danger hover:bg-danger-subtle disabled:opacity-60";

/**
 * The two buttons of the Privacy requests page. Each sends one request to the
 * API (`POST /api/v1/account/data-requests`), then refreshes the page so the
 * list above shows it. A type with an open request has no button: the server
 * would refuse a second one anyway (409), and the page says why.
 *
 * Asking for deletion is the one that needs a second step: the first click
 * opens a modal question, the second sends. Focus starts on "Cancel", so
 * pressing Enter twice cannot send it without the person reading the question.
 * The dialog stays open while the request runs and shows a refusal inside
 * itself, because an error drawn on the page would be behind the modal.
 */
export function PrivacyRequestButton({
  type,
  locale,
  disabled = false,
}: {
  type: DataRequestType;
  locale: Locale;
  disabled?: boolean;
}) {
  const copy = PRIVACY_COPY[locale];
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const status = useRef<HTMLParagraphElement>(null);
  const [asking, setAsking] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const needsConfirm = type === "deletion";

  // The Dialog's own effect calls showModal() first and would focus its close
  // button; this moves focus to the safe choice.
  useEffect(() => {
    if (asking) cancel.current?.focus();
  }, [asking]);

  // The button disables itself once a request is open, which would leave
  // keyboard focus on nothing. Move it to the confirmation, which a screen
  // reader then reads out.
  useEffect(() => {
    if (!sent || asking) return;
    // After the dialog has handed focus back to the button that opened it.
    const frame = requestAnimationFrame(() => status.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [sent, asking]);

  async function send() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/account/data-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(
          payload?.error?.code === "conflict"
            ? copy.alreadyOpen
            : copy.genericError,
        );
        return;
      }
      setSent(true);
      setAsking(false);
      router.refresh();
    } catch {
      setError(copy.networkError);
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <Button
        type="button"
        variant={type === "deletion" ? "secondary" : "primary"}
        loading={pending}
        disabled={disabled}
        onClick={needsConfirm ? () => setAsking(true) : send}
      >
        {pending && !needsConfirm
          ? copy.working
          : type === "deletion"
            ? copy.deletionButton
            : copy.exportButton}
      </Button>
      {needsConfirm && asking && (
        <Dialog
          open
          onClose={() => !pending && setAsking(false)}
          title={copy.confirmTitle}
          description={copy.confirmBody}
          locale={locale}
        >
          {error && (
            <p
              role="alert"
              className="border-danger bg-danger-subtle text-ink rounded-control mb-4 border px-3 py-2 text-sm"
            >
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <button
              ref={cancel}
              type="button"
              disabled={pending}
              onClick={() => setAsking(false)}
              className={buttonClassName("secondary")}
            >
              {copy.confirmNo}
            </button>
            <button
              type="button"
              disabled={pending}
              aria-busy={pending}
              onClick={send}
              className={DANGER_BUTTON_CLASS}
            >
              {pending ? copy.working : copy.confirmYes}
            </button>
          </div>
        </Dialog>
      )}
      {sent && (
        <p
          ref={status}
          role="status"
          tabIndex={-1}
          className="text-ink mt-3 text-sm font-medium outline-none"
        >
          {copy.requestSent}
        </p>
      )}
      {error && !(needsConfirm && asking) && (
        <p role="alert" className="text-danger mt-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
