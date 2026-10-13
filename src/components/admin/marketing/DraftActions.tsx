"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { postJson } from "@/components/admin/agents/post-json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import {
  MARKETING_LIMITS,
  type MarketingStatus,
} from "@/server/domain/marketing";

import { MARKETING_COPY } from "./marketing-copy";

type Action = "approve" | "reject" | "publish" | "edit";

/**
 * The steps a draft can take next. Which buttons show is presentation only:
 * the server checks the administrator, the order of steps, and that the copy
 * breaks no rule before it approves. "I posted this myself" records what a
 * person did; the platform posts nothing.
 */
export function DraftActions({
  id,
  reference,
  status,
  title,
  body,
  violations,
  locale,
}: {
  id: string;
  reference: string;
  status: MarketingStatus;
  title: string;
  body: string;
  violations: number;
  locale: Locale;
}) {
  const copy = MARKETING_COPY[locale];
  const router = useRouter();
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<Action | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // The pressed button can vanish (a final state, or the edit form closing):
  // move focus to the result so it is not lost.
  useEffect(() => {
    if (message) statusRef.current?.focus();
  }, [message]);
  // Opening the editor moves focus into it.
  useEffect(() => {
    if (editing) {
      (
        formRef.current?.elements.namedItem("title") as HTMLElement | null
      )?.focus();
    }
  }, [editing]);

  async function run(action: Action, extra: Record<string, unknown> = {}) {
    if (pending) return;
    if (action === "approve" && violations > 0) {
      setMessage(copy.fixFirst);
      return;
    }
    setPending(action);
    setMessage(null);
    const result = await postJson(`/api/v1/admin/marketing/${id}`, {
      action,
      ...(action === "approve" || action === "reject"
        ? { note: note.trim() || null }
        : {}),
      ...extra,
    });
    setPending(null);
    setMessage(result.ok ? copy.done[action] : copy.actionFailed);
    if (result.ok && action === "edit") setEditing(false);
    router.refresh();
  }

  const statusLine = (
    <p role="status" tabIndex={-1} ref={statusRef} className="text-sm">
      {message}
    </p>
  );

  if (status === "published" || status === "rejected") {
    return <div className="mt-3">{statusLine}</div>;
  }

  if (editing) {
    return (
      <form
        ref={formRef}
        className="mt-3 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget)) as {
            title: string;
            body: string;
          };
          void run("edit", { title: data.title, body: data.body });
        }}
      >
        <Input
          label={copy.titleField}
          name="title"
          defaultValue={title}
          maxLength={MARKETING_LIMITS.title}
          dir="auto"
          required
        />
        <Textarea
          label={copy.bodyField}
          name="body"
          rows={5}
          defaultValue={body}
          maxLength={MARKETING_LIMITS.body}
          dir="auto"
          required
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            size="sm"
            loading={pending === "edit"}
            aria-label={`${copy.saveEdit}: ${reference}`}
          >
            {copy.saveEdit}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setEditing(false)}
            aria-label={`${copy.cancel}: ${reference}`}
          >
            {copy.cancel}
          </Button>
        </div>
        {statusLine}
      </form>
    );
  }

  return (
    <div className="mt-3">
      <Textarea
        label={copy.note}
        name={`note-${id}`}
        rows={2}
        maxLength={MARKETING_LIMITS.note}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        hint={copy.noteHint}
      />
      {status === "approved" && (
        <p className="text-ink-muted mt-2 text-sm">{copy.postedNote}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {status === "draft" && (
          <>
            <Button
              type="button"
              size="sm"
              loading={pending === "approve"}
              aria-label={`${copy.approve}: ${reference}`}
              onClick={() => run("approve")}
            >
              {copy.approve}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setEditing(true)}
              aria-label={`${copy.edit}: ${reference}`}
            >
              {copy.edit}
            </Button>
          </>
        )}
        {status === "approved" && (
          <Button
            type="button"
            size="sm"
            loading={pending === "publish"}
            aria-label={`${copy.markPosted}: ${reference}`}
            onClick={() => run("publish")}
          >
            {copy.markPosted}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          loading={pending === "reject"}
          aria-label={`${copy.reject}: ${reference}`}
          onClick={() => run("reject")}
        >
          {copy.reject}
        </Button>
      </div>
      <div className="mt-2">{statusLine}</div>
    </div>
  );
}
