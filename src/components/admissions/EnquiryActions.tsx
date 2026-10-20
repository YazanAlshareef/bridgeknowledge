"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";

import { ADMISSIONS_COPY } from "./admissions-copy";

/**
 * Everything a member of staff can do to one enquiry, by status. The server
 * checks every step; this only shows the steps that make sense. Nothing here
 * sends a message to a college.
 *
 * Approve and "mark sent" quote the fingerprint of the stored text, so they are
 * refused if the text changed since this page loaded. An approved text is shown
 * read-only: to change it you withdraw the approval first.
 */
export function EnquiryActions({
  id,
  reference,
  status,
  hasFlags,
  subject,
  body,
  textHash,
  locale,
}: {
  id: string;
  reference: string;
  status: string;
  hasFlags: boolean;
  subject: string;
  body: string;
  /** Fingerprint of the stored text; approve and sent must quote it. */
  textHash: string;
  locale: Locale;
}) {
  const copy = ADMISSIONS_COPY[locale];
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  // The server answers before the page has the new text and its fingerprint.
  // Until the refresh lands, approve and sent would quote the old ones.
  const [refreshing, startRefresh] = useTransition();
  const settling = refreshing && pending === null;
  const [message, setMessage] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);
  const [subjectText, setSubjectText] = useState(subject);
  const [bodyText, setBodyText] = useState(body);
  const dirty = subjectText !== subject || bodyText !== body;
  const editable = status === "needs_info" || status === "drafted";

  async function call(
    step: string,
    path: string,
    method: "PATCH" | "POST",
    payload?: Record<string, unknown>,
  ) {
    if (pending || refreshing) return;
    setPending(step);
    setMessage(null);
    try {
      const response = await fetch(`/api/v1/admin/admissions/${id}${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload ?? {}),
      });
      if (!response.ok) {
        setMessage({ text: copy.failed, failed: true });
        return;
      }
      setMessage({ text: copy.saved, failed: false });
      startRefresh(() => router.refresh());
    } catch {
      setMessage({ text: copy.failed, failed: true });
    } finally {
      setPending(null);
    }
  }

  const fields = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return Object.fromEntries(new FormData(event.currentTarget)) as Record<
      string,
      string
    >;
  };

  return (
    <div className="mt-4 grid gap-5">
      {editable && (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void call("save", "", "PATCH", {
              subject: subjectText,
              body: bodyText,
            });
          }}
        >
          <Input
            label={copy.subject}
            name="subject"
            value={subjectText}
            onChange={(e) => setSubjectText(e.target.value)}
            maxLength={150}
            dir="ltr"
          />
          <Textarea
            label={copy.body}
            name="body"
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            rows={14}
            maxLength={4000}
            dir="ltr"
            hint={copy.placeholderHint}
          />
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              loading={pending === "save"}
              aria-label={`${copy.save}: ${reference}`}
            >
              {pending === "save" ? copy.saving : copy.save}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={pending === "recheck"}
              onClick={() => void call("recheck", "/recheck", "POST")}
              aria-label={`${copy.recheck}: ${reference}`}
            >
              {copy.recheck}
            </Button>
          </div>
        </form>
      )}

      {status === "approved" && (
        <div className="grid gap-3">
          <p className="text-sm font-medium">{copy.approvedText}</p>
          <p className="text-sm font-medium">
            <bdi dir="ltr">{subject}</bdi>
          </p>
          <p
            data-approved-text
            className="border-line bg-surface-sunken rounded-card border p-3 text-sm break-words whitespace-pre-wrap"
          >
            <bdi dir="ltr">{body}</bdi>
          </p>
          <div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={pending === "withdraw"}
              onClick={() =>
                // Saving the same words is an edit: the server withdraws the approval.
                void call("withdraw", "", "PATCH", { subject, body })
              }
              aria-label={`${copy.withdraw}: ${reference}`}
            >
              {copy.withdraw}
            </Button>
          </div>
        </div>
      )}

      {editable && (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            const d = fields(e);
            if (settling) return;
            if (dirty) {
              setMessage({ text: copy.unsaved, failed: true });
              return;
            }
            void call("approve", "/approve", "POST", {
              textHash,
              ...(d.acknowledgement?.trim()
                ? { acknowledgement: d.acknowledgement.trim() }
                : {}),
            });
          }}
        >
          <p className="text-sm font-medium">{copy.approveHeading}</p>
          {hasFlags && (
            <Textarea
              label={copy.acknowledgement}
              name="acknowledgement"
              rows={2}
              maxLength={1000}
            />
          )}
          <div>
            <Button
              type="submit"
              size="sm"
              loading={pending === "approve" || settling}
              aria-label={`${copy.approve}: ${reference}`}
            >
              {copy.approve}
            </Button>
          </div>
        </form>
      )}

      {status === "approved" && (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            const d = fields(e);
            if (settling) return;
            void call("sent", "/sent", "POST", { textHash, note: d.note });
          }}
        >
          <p className="text-sm font-medium">{copy.sentHeading}</p>
          <Textarea
            label={copy.sentNote}
            name="note"
            rows={2}
            maxLength={1000}
          />
          <div>
            <Button
              type="submit"
              size="sm"
              loading={pending === "sent" || settling}
              aria-label={`${copy.markSent}: ${reference}`}
            >
              {copy.markSent}
            </Button>
          </div>
        </form>
      )}

      {status === "sent" && (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            const d = fields(e);
            void call("response", "/response", "POST", { note: d.note });
          }}
        >
          <p className="text-sm font-medium">{copy.responseHeading}</p>
          <Textarea
            label={copy.responseNote}
            name="note"
            rows={3}
            maxLength={1000}
          />
          <div>
            <Button
              type="submit"
              size="sm"
              loading={pending === "response"}
              aria-label={`${copy.recordResponse}: ${reference}`}
            >
              {copy.recordResponse}
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {status !== "closed" && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={pending === "close"}
            onClick={() => void call("close", "/close", "POST")}
            aria-label={`${copy.close}: ${reference}`}
          >
            {copy.close}
          </Button>
        )}
        <p role="status" className="text-sm">
          {message?.text}
        </p>
      </div>
    </div>
  );
}
