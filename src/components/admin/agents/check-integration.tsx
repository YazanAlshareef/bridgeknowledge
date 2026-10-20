"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/locale";

import { AGENTS_COPY } from "./agents-copy";
import { postJson } from "./post-json";

/**
 * Run a real check and say what came of it. The result is stored by the server
 * and shown by the page after it refreshes; this only reports that the attempt
 * was made, or that it could not be.
 */
export function CheckIntegration({
  integrationKey,
  integrationName,
  locale,
}: {
  integrationKey: string;
  integrationName: string;
  locale: Locale;
}) {
  const copy = AGENTS_COPY[locale].integrations;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);

  async function run() {
    if (pending) return;
    setPending(true);
    setMessage(null);
    const result = await postJson(
      `/api/v1/admin/agent-integrations/${integrationKey}/check`,
    );
    setPending(false);
    if (!result.ok) {
      setMessage({ text: copy.checkFailed, failed: true });
      return;
    }
    setMessage({ text: copy.checked, failed: false });
    router.refresh();
  }

  return (
    <div>
      <Button
        variant="secondary"
        size="sm"
        loading={pending}
        aria-label={`${copy.check}: ${integrationName}`}
        onClick={run}
      >
        {pending ? copy.checking : copy.check}
      </Button>
      <p role="status" className="text-ink-muted mt-1 text-xs">
        {message?.text}
      </p>
    </div>
  );
}
