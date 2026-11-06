"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  ConsentError,
  ConsentLinkRow,
  ConsentNotice,
} from "@/components/links/consent-ui";
import { Button } from "@/components/ui/button";
import { FormNote } from "@/components/ui/form-note";
import { Input } from "@/components/ui/input";
import type { Locale } from "@/lib/locale";
import type { AgentLink } from "@/server/services/agent-links.service";

type Link = Omit<AgentLink, "createdAt" | "verifiedAt"> & {
  createdAt: Date | string;
  verifiedAt: Date | string | null;
};

const COPY = {
  en: {
    agentLead:
      "Ask a student to let you represent them. Once they accept, you can start applications for them from any school's page. You see only the applications you start, never their others.",
    studentLead:
      "A counsellor or agency can ask to represent you. If you accept, they can start applications for you, and see and act on the ones they start. You can remove them at any time; they lose access straight away.",
    emailLabel: "The student's email address",
    send: "Send request",
    sending: "Sending…",
    // Split around the email, which is rendered isolated (<bdi>) so a
    // left-to-right address cannot reorder the Arabic sentence around it.
    sentBefore: "If ",
    sentAfter:
      " has a student account, they will see your request next time they sign in. It appears here once they accept.",
    none: "No links yet.",
    active: "Linked",
    pending: "Awaiting your answer",
    wantsToRepresent: "wants to represent you",
    accept: "Accept",
    decline: "Decline",
    remove: "Remove",
    failed: "That did not work. Try again.",
  },
  ar: {
    agentLead:
      "اطلب من الطالب يسمح لك تمثّله. أول ما يقبل، تقدر تبدأ طلبات باسمه من صفحة أي معهد. وتشوف بس الطلبات اللي بدأتها أنت، مو باقي طلباته.",
    studentLead:
      "المستشار التعليمي أو الوكالة يمكنه أن يطلب تمثيلك. إذا قبلت، يقدر يبدأ طلبات باسمك ويتابع الطلبات اللي بدأها. وتقدر تشيله متى ما تبي، وما يقدر يشوفها بعدها.",
    emailLabel: "البريد الإلكتروني للطالب",
    send: "أرسل الطلب",
    sending: "جارٍ الإرسال…",
    sentBefore: "إذا كان عند ",
    sentAfter:
      " حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق.",
    none: "ما فيه ربط للحين.",
    active: "مربوط",
    pending: "بانتظار ردك",
    wantsToRepresent: "يبي يمثّلك",
    accept: "اقبل",
    decline: "ارفض",
    remove: "شيل الربط",
    failed: "تعذّر تنفيذ ذلك. حاول مرة أخرى.",
  },
} satisfies Record<Locale, unknown>;

/**
 * The dashboard's agent section (D-0026): an agent asks to represent a
 * student, the student accepts or declines, and either can end it.
 *
 * The same shape as `FamilyLinks`, through `/api/v1/agent-links`. The page
 * is refreshed from the server after every action rather than patched
 * locally, so what is shown is what was stored.
 */
export function AgentLinks({
  links,
  viewerRole,
  locale = "en",
}: {
  links: Link[];
  viewerRole: "agent" | "student";
  locale?: Locale;
}) {
  const copy = COPY[locale];
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function call(url: string, body: object, after?: () => void) {
    if (pending) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setError(copy.failed);
        return;
      }
      after?.();
      router.refresh();
    } catch {
      setError(copy.failed);
    } finally {
      setPending(false);
    }
  }

  // A removed link is history, not something to act on; hide it.
  const visible = links.filter((link) => link.status !== "revoked");

  return (
    <div>
      <p className="text-ink-muted max-w-2xl text-sm leading-relaxed">
        {viewerRole === "agent" ? copy.agentLead : copy.studentLead}
      </p>

      {viewerRole === "agent" && (
        <>
          <FormNote locale={locale} className="mt-5" />
          <form
            className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              const sentTo = email.trim();
              void call("/api/v1/agent-links", { studentEmail: sentTo }, () => {
                setNotice(sentTo);
                setEmail("");
              });
            }}
          >
            <Input
              id="agent-student-email"
              type="email"
              label={copy.emailLabel}
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              // Someone else's address, not the visitor's own: nothing to fill in.
              autoComplete="off"
              inputMode="email"
              enterKeyHint="go"
              autoCapitalize="none"
              spellCheck={false}
              dir="ltr"
              className="rtl:text-end"
            />
            <Button type="submit" disabled={pending}>
              {pending ? copy.sending : copy.send}
            </Button>
          </form>
        </>
      )}

      {notice && (
        <ConsentNotice>
          {copy.sentBefore}
          <bdi>{notice}</bdi>
          {copy.sentAfter}
        </ConsentNotice>
      )}
      {error && <ConsentError>{error}</ConsentError>}

      {visible.length === 0 ? (
        <p className="text-ink-muted mt-5 text-sm">{copy.none}</p>
      ) : (
        <ul className="mt-5 space-y-3">
          {visible.map((link) => {
            const who = link.otherParty.name ?? link.otherParty.email;
            const asksStudent =
              link.viewerIs === "student" && link.status === "pending";
            return (
              <ConsentLinkRow
                key={link.id}
                name={who}
                request={asksStudent ? copy.wantsToRepresent : undefined}
                meta={
                  link.otherParty.agencyName ? (
                    <bdi>{link.otherParty.agencyName}</bdi>
                  ) : undefined
                }
                status={link.status === "active" ? "active" : "pending"}
                statusLabel={
                  link.status === "active" ? copy.active : copy.pending
                }
                actions={
                  asksStudent ? (
                    <>
                      <Button
                        disabled={pending}
                        aria-label={`${copy.accept}: ${who}`}
                        onClick={() =>
                          call(`/api/v1/agent-links/${link.id}`, {
                            action: "accept",
                          })
                        }
                      >
                        {copy.accept}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={pending}
                        aria-label={`${copy.decline}: ${who}`}
                        onClick={() =>
                          call(`/api/v1/agent-links/${link.id}`, {
                            action: "decline",
                          })
                        }
                      >
                        {copy.decline}
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="secondary"
                      disabled={pending}
                      aria-label={`${copy.remove}: ${who}`}
                      onClick={() =>
                        call(`/api/v1/agent-links/${link.id}`, {
                          action: "revoke",
                        })
                      }
                    >
                      {copy.remove}
                    </Button>
                  )
                }
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
