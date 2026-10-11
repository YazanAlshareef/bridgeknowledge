"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import { SUPPORT_CASE_STATUSES } from "@/server/domain/knowledge";

import { ADMIN_SUPPORT_COPY } from "./admin-support-copy";

/** Move a request along and leave the customer a reply. The server checks the move is allowed. */
export function CaseUpdate({
  id,
  status,
  note,
  reference,
  locale,
}: {
  id: string;
  status: string;
  note: string | null;
  reference: string;
  locale: Locale;
}) {
  const copy = ADMIN_SUPPORT_COPY[locale].support;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const d = Object.fromEntries(new FormData(event.currentTarget)) as Record<
      string,
      string
    >;
    const body: Record<string, unknown> = { assignToMe: true };
    if (d.status !== status) body.status = d.status;
    if (d.note?.trim() && d.note.trim() !== (note ?? ""))
      body.resolutionNote = d.note.trim();
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/admin/support-cases/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setMessage({ text: copy.failed, failed: true });
        return;
      }
      setMessage({ text: copy.saved, failed: false });
      router.refresh();
    } catch {
      setMessage({ text: copy.failed, failed: true });
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mt-3 grid gap-3 sm:grid-cols-2"
      aria-label={reference}
    >
      <Select label={copy.status} name="status" defaultValue={status}>
        {SUPPORT_CASE_STATUSES.map((s) => (
          <option key={s} value={s}>
            {copy.statuses[s]}
          </option>
        ))}
      </Select>
      <Textarea
        label={copy.note}
        name="note"
        rows={2}
        defaultValue={note ?? ""}
        maxLength={1000}
      />
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          loading={pending}
          aria-label={`${copy.update}: ${reference}`}
        >
          {pending ? copy.saving : copy.update}
        </Button>
        <p role="status" className="text-sm">
          {message?.text}
        </p>
      </div>
    </form>
  );
}
