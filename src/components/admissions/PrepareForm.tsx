"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Locale } from "@/lib/locale";

import { ADMISSIONS_COPY } from "./admissions-copy";

/** Ask the agent to prepare a draft for an application. Nothing is sent. */
export function PrepareForm({ locale }: { locale: Locale }) {
  const copy = ADMISSIONS_COPY[locale].prepare;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const reference = String(new FormData(form).get("reference") ?? "").trim();
    if (reference.length < 3) return;
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/v1/admin/admissions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ applicationReference: reference }),
      });
      if (!response.ok) {
        setMessage({ text: copy.failed, failed: true });
        return;
      }
      const body = (await response.json()) as { data: { reference: string } };
      setMessage({
        text: `${copy.done} ${body.data.reference}`,
        failed: false,
      });
      form.reset();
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
      noValidate
      className="border-line bg-surface rounded-card mt-6 grid gap-4 border p-5"
    >
      <Input
        label={copy.label}
        hint={copy.hint}
        name="reference"
        dir="ltr"
        autoComplete="off"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          {pending ? copy.submitting : copy.submit}
        </Button>
        <p role="status" className="text-sm">
          {message?.text}
        </p>
      </div>
    </form>
  );
}
