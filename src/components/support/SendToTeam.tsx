"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/locale";

import { SUPPORT_COPY } from "./support-copy";
import { localizedHref } from "@/lib/locale-path";

/**
 * Hand a question to our staff. The only place a person's words are saved, and
 * only when they press the button, after being told what is sent.
 */
export function SendToTeam({
  message,
  applicationId,
  signedIn,
  locale,
}: {
  message: string;
  applicationId?: string;
  signedIn: boolean;
  locale: Locale;
}) {
  const copy = SUPPORT_COPY[locale].team;
  const to = (path: string) => localizedHref(path, locale);
  const router = useRouter();
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "sending" }
    | { kind: "sent"; reference: string }
    | { kind: "error"; text: string }
  >({ kind: "idle" });

  if (!signedIn) {
    return (
      <p className="text-sm">
        {copy.needAccount}{" "}
        <Link
          href={to("/register")}
          className="text-accent underline underline-offset-4"
        >
          {copy.register}
        </Link>
      </p>
    );
  }
  if (state.kind === "sent") {
    return (
      <p role="status" className="text-sm">
        {copy.sent(state.reference)}
      </p>
    );
  }

  async function send() {
    setState({ kind: "sending" });
    try {
      const response = await fetch("/api/v1/support/cases", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, applicationId, locale }),
      });
      if (!response.ok) {
        setState({
          kind: "error",
          text: response.status === 429 ? copy.rate : copy.failed,
        });
        return;
      }
      const body = (await response.json()) as { data: { reference: string } };
      setState({ kind: "sent", reference: body.data.reference });
      // The page lists the visitor's requests; without this it still says none.
      router.refresh();
    } catch {
      setState({ kind: "error", text: copy.failed });
    }
  }

  return (
    <div>
      <p className="text-ink-muted mb-2 text-sm">{copy.consent}</p>
      <Button
        variant="secondary"
        loading={state.kind === "sending"}
        onClick={send}
      >
        {state.kind === "sending" ? copy.sending : copy.send}
      </Button>
      <p role="alert" className="mt-2 text-sm">
        {state.kind === "error" ? state.text : null}
      </p>
    </div>
  );
}
