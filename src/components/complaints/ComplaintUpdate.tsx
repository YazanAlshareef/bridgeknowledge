"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_SEVERITIES,
  COMPLAINT_STATUSES,
} from "@/server/domain/complaints";

import { COMPLAINTS_COPY } from "./complaints-copy";

/** Move a complaint along and write the reply the customer will see. */
export function ComplaintUpdate({
  id,
  status,
  severity,
  category,
  note,
  draft,
  reference,
  locale,
}: {
  id: string;
  status: string;
  severity: string;
  category: string;
  note: string | null;
  draft: string | null;
  reference: string;
  locale: Locale;
}) {
  const copy = COMPLAINTS_COPY[locale].admin;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [text, setText] = useState(note ?? "");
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
    if (d.severity !== severity) body.severity = d.severity;
    if (d.category !== category) body.category = d.category;
    if (d.note?.trim() && d.note.trim() !== (note ?? ""))
      body.resolutionNote = d.note.trim();
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/admin/complaints/${id}`, {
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
        {COMPLAINT_STATUSES.map((s) => (
          <option key={s} value={s}>
            {COMPLAINTS_COPY[locale].mine.status[s]}
          </option>
        ))}
      </Select>
      <Select label={copy.severity} name="severity" defaultValue={severity}>
        {COMPLAINT_SEVERITIES.map((s) => (
          <option key={s} value={s}>
            {copy.severities[s]}
          </option>
        ))}
      </Select>
      <Select label={copy.category} name="category" defaultValue={category}>
        {COMPLAINT_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {copy.categories[c]}
          </option>
        ))}
      </Select>
      <Textarea
        label={copy.note}
        name="note"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={1000}
      />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        {draft && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              // Drop the last line, which says the draft was not sent.
              setText(draft.split("\n").slice(0, -1).join("\n").slice(0, 1000))
            }
          >
            {copy.useDraft}
          </Button>
        )}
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
