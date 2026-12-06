import { emailSettings, isDevelopment, type EmailSettings } from "@/lib/env";
import { logSecurityEvent } from "@/server/security/security-log";

/**
 * The one way an email leaves this application (D-0073).
 *
 * Resend's HTTP API, called with `fetch`: no SDK dependency for one POST.
 * Without a provider the message is printed in development, captured in
 * memory under test, and dropped in production (see `emailSettings`).
 *
 * Sending never throws. Every caller is a side effect of something the person
 * already did (a reset request, a message, a status change), and a mail
 * outage must not turn that into an error. The result says what happened so a
 * caller that cares (none does today) can tell.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  /**
   * Resend drops a second request with the same key for 24 hours, so a retry
   * of the same notice is not a second email. At most 256 characters.
   */
  idempotencyKey?: string;
  /**
   * A fixed, non-personal name for the kind of mail ("password_reset"), sent
   * as a Resend tag so delivery can be read by kind in their dashboard.
   */
  kind: string;
}

export type SendResult =
  | { status: "sent"; id: string | null }
  | { status: "logged" }
  | { status: "skipped"; reason: "not_configured" | "invalid" }
  | { status: "failed"; reason: string };

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;

/** What `log` mode keeps under test, newest last. Never filled in production. */
const outbox: EmailMessage[] = [];

/** Test-only: the messages "sent" in log mode, and a way to clear them. */
export const testOutbox = {
  messages: (): readonly EmailMessage[] => outbox,
  clear: (): void => {
    outbox.length = 0;
  },
};

export async function sendEmail(
  message: EmailMessage,
  settings: EmailSettings = emailSettings(),
  fetcher: typeof fetch = fetch,
): Promise<SendResult> {
  if (settings.mode === "disabled") {
    logSecurityEvent("email_not_sent", { reason: message.kind });
    return { status: "skipped", reason: settings.reason };
  }

  if (settings.mode === "log") {
    outbox.push(message);
    if (isDevelopment()) {
      // Development only: the whole point is to see the link without a
      // provider. `log` mode is never chosen in production (emailSettings).
      console.warn(
        `[email:${message.kind}] to ${message.to}\nSubject: ${message.subject}\n\n${message.text}`,
      );
    }
    return { status: "logged" };
  }

  try {
    const response = await fetcher(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${settings.apiKey}`,
        "content-type": "application/json",
        ...(message.idempotencyKey
          ? { "idempotency-key": message.idempotencyKey.slice(0, 256) }
          : {}),
      },
      body: JSON.stringify({
        from: settings.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(settings.replyTo ? { reply_to: settings.replyTo } : {}),
        tags: [{ name: "kind", value: message.kind }],
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });

    if (!response.ok) {
      // The status only: a provider's error body can echo the recipient.
      const reason = `http_${response.status}`;
      logSecurityEvent("email_send_failed", {
        reason: `${message.kind}:${reason}`,
      });
      return { status: "failed", reason };
    }

    const body = (await response.json().catch(() => null)) as {
      id?: unknown;
    } | null;
    return {
      status: "sent",
      id: typeof body?.id === "string" ? body.id : null,
    };
  } catch (caught) {
    const reason =
      caught instanceof Error && caught.name === "TimeoutError"
        ? "timeout"
        : "network";
    logSecurityEvent("email_send_failed", {
      reason: `${message.kind}:${reason}`,
    });
    return { status: "failed", reason };
  }
}
