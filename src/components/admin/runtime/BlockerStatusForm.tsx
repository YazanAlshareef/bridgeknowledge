"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import { BLOCKER_STATUSES } from "@/server/domain/agent-runtime";

import { RUNTIME_COPY } from "./runtime-copy";

/** Change a blocker's status with an optional note. The server checks who may. */
export function BlockerStatusForm({
  id,
  keyLabel,
  status,
  note,
  locale,
}: {
  id: string;
  keyLabel: string;
  status: string;
  note: string | null;
  locale: Locale;
}) {
  const copy = RUNTIME_COPY[locale].blockers;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = Object.fromEntries(
      new FormData(event.currentTarget),
    ) as Record<string, string>;
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/admin/blockers/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          status: data.status,
          note: data.note?.trim() || null,
        }),
      });
      setMessage(response.ok ? copy.saved : copy.failed);
      if (response.ok) router.refresh();
    } catch {
      setMessage(copy.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mt-3 grid gap-3 sm:grid-cols-2"
      aria-label={keyLabel}
    >
      <Select label={copy.change} name="status" defaultValue={status}>
        {BLOCKER_STATUSES.map((s) => (
          <option key={s} value={s}>
            {copy.status[s]}
          </option>
        ))}
      </Select>
      <Textarea
        label={copy.note}
        name="note"
        rows={2}
        defaultValue={note ?? ""}
        maxLength={500}
      />
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          loading={pending}
          aria-label={`${copy.save}: ${keyLabel}`}
        >
          {copy.save}
        </Button>
        <p role="status" className="text-sm">
          {message}
        </p>
      </div>
    </form>
  );
}
