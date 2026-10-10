"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/locale";
import type { DataRequestType } from "@/server/domain/enums";

import { PRIVACY_COPY } from "./privacy-copy";

/**
 * The two buttons of the Privacy requests page. Each sends one request to the
 * API (`POST /api/v1/account/data-requests`), then refreshes the page so the
 * list above shows it. A type with an open request has no button: the server
 * would refuse a second one anyway (409), and the page says why.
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

  // The button disables itself once a request is open, which would leave
  // keyboard focus on nothing. Move it to the confirmation, which a screen
  // reader then reads out.
  useEffect(() => {
    if (sent) status.current?.focus();
  }, [sent]);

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
        onClick={send}
      >
        {pending
          ? copy.working
          : type === "deletion"
            ? copy.deletionButton
            : copy.exportButton}
      </Button>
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
      {error && (
        <p role="alert" className="text-danger mt-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
