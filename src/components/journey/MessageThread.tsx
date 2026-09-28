"use client";

import { useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type {
  ApplicationMessage,
  MessageSide,
} from "@/server/services/messaging.service";
import { FIELD_BASE_CLASS } from "@/components/ui/field";

/** `createdAt` is a Date from the server render and a string from JSON. */
type Message = Omit<ApplicationMessage, "createdAt"> & {
  createdAt: Date | string;
};

export interface MessageThreadProps {
  applicationId: string;
  initialMessages: Message[];
  /** Which side the viewer is on, for the copy around the thread. */
  viewerSide: Exclude<MessageSide, "platform">;
  /** The other party's name: the school for an applicant, and vice versa. */
  counterpartName: string;
  maxLength: number;
}

const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const subscribeNever = () => () => {};

/**
 * A message's time, in the reader's own time zone.
 *
 * The server cannot know that zone, and React keeps the server's text on
 * hydration even with `suppressHydrationWarning` (that flag only silences
 * the warning). So the server renders the `<time>` element with its
 * machine-readable value and no text, and the client fills the text in. An
 * earlier version formatted on the server too, which showed existing
 * messages in UTC and new ones in local time, in the same thread.
 */
function MessageTime({ createdAt }: { createdAt: Date | string }) {
  const onClient = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const date = new Date(createdAt);
  return (
    <time dateTime={date.toISOString()}>
      {onClient ? TIME_FORMAT.format(date) : null}
    </time>
  );
}

/**
 * The applicant ↔ school thread on one application.
 *
 * Sending replaces the whole list with the server's copy (the POST returns
 * the thread) rather than appending locally, for the same reason the journey
 * timeline refetches: what the other side reads is what the server stored.
 */
export function MessageThread({
  applicationId,
  initialMessages,
  viewerSide,
  counterpartName,
  maxLength,
}: MessageThreadProps) {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim() === "") return;

    setPending(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/applications/${applicationId}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ body: draft }),
        },
      );
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error?.message ?? "The message could not be sent.");
        return;
      }
      setMessages(payload.data);
      setDraft("");
    } catch {
      setError("The message could not be sent. Check your connection.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {/* School accounts are self-claimed and unverified (D-0018), so a
          message shown under a school's name may not come from the school.
          The classic abuse is new payment instructions. Until accounts are
          verified, the applicant is told plainly, every time. */}
      {viewerSide === "applicant" && (
        <p className="border-border-subtle bg-surface-muted text-ink rounded-token mb-4 border p-3 text-sm">
          <strong className="font-semibold">Payment safety:</strong> school
          accounts on Bridge Knowledge are not verified yet. Never send money or
          bank details because of a message here. Confirm any payment
          instructions with the school through its official website.
        </p>
      )}

      {messages.length === 0 ? (
        <p className="text-ink-muted text-sm">
          {viewerSide === "school"
            ? "No messages yet. A message you send here goes to the applicant."
            : `No messages yet. Ask ${counterpartName} anything about this application.`}
        </p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Messages">
          {messages.map((message) => (
            <li
              key={message.id}
              className={cn(
                "rounded-token-lg max-w-[85%] border p-3",
                message.mine
                  ? "border-primary-subtle bg-primary-subtle self-end"
                  : "border-border-subtle bg-surface-muted self-start",
              )}
            >
              <p className="text-ink-muted flex flex-wrap gap-x-2 text-xs">
                <span className="text-ink font-semibold">
                  {message.mine ? "You" : message.senderName}
                </span>
                <MessageTime createdAt={message.createdAt} />
              </p>
              <p className="text-ink mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap">
                {message.body}
              </p>
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={send} className="mt-6">
        <label
          htmlFor="message-body"
          className="text-ink block text-sm font-medium"
        >
          {viewerSide === "school"
            ? "Message the applicant"
            : `Message ${counterpartName}`}
        </label>
        <textarea
          id="message-body"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={maxLength}
          rows={4}
          required
          className={cn(FIELD_BASE_CLASS, "mt-2 block w-full p-3")}
        />
        {/* Honest about delivery: nothing emails or notifies the other side
            yet, so the message waits until they open this application. */}
        <p className="text-ink-muted mt-2 text-xs">
          {viewerSide === "school"
            ? "The applicant sees this the next time they open their application. There are no email notifications yet."
            : `${counterpartName} sees this the next time they open your application. There are no email notifications yet.`}
        </p>
        {error && (
          <p role="alert" className="text-danger mt-2 text-sm">
            {error}
          </p>
        )}
        <Button type="submit" className="mt-3" disabled={pending}>
          {pending ? "Sending…" : "Send message"}
        </Button>
      </form>
    </div>
  );
}
