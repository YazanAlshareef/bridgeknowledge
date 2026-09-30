"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { intlLocale, type Locale } from "@/lib/locale";
import type {
  ApplicationMessage,
  MessageSide,
} from "@/server/services/messaging.service";
import { FIELD_BASE_CLASS } from "@/components/ui/field";

import { JOURNEY_COPY } from "./journey-copy";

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
  locale?: Locale;
  /**
   * The application is still a draft, so the school cannot see it or this
   * thread yet (`canAccessApplication`). The delivery note says so.
   */
  isDraft?: boolean;
}

const TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
};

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
function MessageTime({
  createdAt,
  locale,
}: {
  createdAt: Date | string;
  locale: Locale;
}) {
  const onClient = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const date = new Date(createdAt);
  return (
    <time dateTime={date.toISOString()}>
      {onClient
        ? new Intl.DateTimeFormat(
            locale === "ar" ? intlLocale("ar") : "en-GB",
            TIME_OPTIONS,
          ).format(date)
        : null}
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
  locale = "en",
  isDraft = false,
}: MessageThreadProps) {
  const copy = JOURNEY_COPY[locale];
  const [messages, setMessages] = useState(initialMessages);

  // Seeing the thread is reading it. Sent once when it is shown, and only if
  // there is something to read; the unread badge on the dashboard clears
  // from this. Fire-and-forget: failing to mark read must not break the
  // thread, and the next visit tries again.
  //
  // Once it is marked, the page is refreshed: the header's "New messages" dot
  // and the dashboard's badge are rendered by the server, and a soft
  // navigation keeps the header, so without this the dot would outlive the
  // reading until a hard reload.
  const router = useRouter();
  const hasMessages = initialMessages.length > 0;
  useEffect(() => {
    if (!hasMessages) return;
    fetch(`/api/v1/applications/${applicationId}/messages/read`, {
      method: "POST",
    })
      .then((response) => {
        if (response.ok) router.refresh();
      })
      .catch(() => undefined);
  }, [applicationId, hasMessages, router]);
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
        setError(
          payload.error?.code === "rate_limited"
            ? copy.sendRateLimited
            : (payload.error?.message ?? copy.sendFailed),
        );
        return;
      }
      setMessages(payload.data);
      setDraft("");
    } catch {
      setError(copy.sendNetworkFailed);
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {/* A school account is confirmed by an administrator before it sees
          anything (D-0022), but that is a manual check, not proof, and an
          account can be taken over. The classic abuse is new payment
          instructions, so the applicant is told plainly, every time. */}
      {viewerSide === "applicant" && (
        <p className="border-border-subtle bg-surface-muted text-ink rounded-token mb-4 border p-3 text-sm">
          <strong className="font-semibold">{copy.paymentSafetyTitle}</strong>{" "}
          {copy.paymentSafety}
        </p>
      )}

      {messages.length === 0 ? (
        <p className="text-ink-muted text-sm">
          {viewerSide === "school"
            ? copy.noMessagesSchool
            : copy.noMessagesApplicant(counterpartName)}
        </p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label={copy.messagesLabel}>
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
                  {message.mine ? (
                    copy.you
                  ) : (
                    <bdi>
                      {message.senderName ??
                        (message.side === "platform"
                          ? copy.platformName
                          : copy.applicantName)}
                    </bdi>
                  )}
                </span>
                <MessageTime createdAt={message.createdAt} locale={locale} />
              </p>
              <p className="text-ink mt-1 text-sm leading-relaxed break-words whitespace-pre-wrap">
                {/* dir="auto": each message takes the direction of its own
                    first letter, so an Arabic message reads right to left in
                    an English page and the reverse. */}
                <span dir="auto" className="block">
                  {message.body}
                </span>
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
            ? copy.messageApplicant
            : copy.messageTo(counterpartName)}
        </label>
        <textarea
          id="message-body"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={maxLength}
          dir="auto"
          rows={4}
          required
          className={cn(FIELD_BASE_CLASS, "mt-2 block w-full p-3")}
        />
        {/* Honest about delivery: nothing emails or notifies the other side
            yet, so the message waits until they open this application. */}
        <p className="text-ink-muted mt-2 text-xs">
          {viewerSide === "school"
            ? copy.deliverySchool
            : isDraft
              ? copy.deliveryDraft(counterpartName)
              : copy.deliveryApplicant(counterpartName)}
        </p>
        {error && (
          <p role="alert" className="text-danger mt-2 text-sm">
            {error}
          </p>
        )}
        <Button type="submit" className="mt-3" disabled={pending}>
          {pending ? copy.sending : copy.send}
        </Button>
      </form>
    </div>
  );
}
