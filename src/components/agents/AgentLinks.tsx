"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { FIELD_CLASS, LABEL_CLASS } from "@/components/ui/field";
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
      "المستشار أو الوكالة يقدر يطلب يمثّلك. إذا قبلت، يقدر يبدأ طلبات باسمك ويتابع الطلبات اللي بدأها. وتقدر تشيله متى ما تبي، وما يقدر يشوفها بعدها.",
    emailLabel: "البريد الإلكتروني للطالب",
    send: "أرسل الطلب",
    sending: "جاري الإرسال…",
    sentBefore: "إذا كان عند ",
    sentAfter:
      " حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق.",
    none: "ما فيه ربط للحين.",
    active: "مربوط",
    wantsToRepresent: "يبي يمثّلك",
    accept: "اقبل",
    decline: "ارفض",
    remove: "شيل الربط",
    failed: "ما زبطت، حاول مرة ثانية.",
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
      <p className="text-ink-muted text-sm leading-relaxed">
        {viewerRole === "agent" ? copy.agentLead : copy.studentLead}
      </p>

      {viewerRole === "agent" && (
        <form
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            const sentTo = email.trim();
            void call("/api/v1/agent-links", { studentEmail: sentTo }, () => {
              setNotice(sentTo);
              setEmail("");
            });
          }}
        >
          <div>
            <label htmlFor="agent-student-email" className={LABEL_CLASS}>
              {copy.emailLabel}
            </label>
            <input
              id="agent-student-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="off"
              className={FIELD_CLASS}
            />
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? copy.sending : copy.send}
          </Button>
        </form>
      )}

      {notice && (
        <p role="status" className="text-ink mt-3 text-sm">
          {copy.sentBefore}
          <bdi>{notice}</bdi>
          {copy.sentAfter}
        </p>
      )}
      {error && (
        <p role="alert" className="text-danger mt-3 text-sm">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="text-ink-muted mt-4 text-sm">{copy.none}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {visible.map((link) => (
            <li
              key={link.id}
              className="border-border-subtle bg-surface-raised rounded-token-lg flex flex-wrap items-center justify-between gap-3 border p-4"
            >
              <div className="min-w-0">
                <p className="text-ink font-medium wrap-anywhere">
                  <bdi>{link.otherParty.name ?? link.otherParty.email}</bdi>
                  {link.viewerIs === "student" && link.status === "pending" && (
                    <span className="text-ink-muted font-normal">
                      {" "}
                      {copy.wantsToRepresent}
                    </span>
                  )}
                </p>
                <p className="text-ink-muted text-sm">
                  {link.otherParty.agencyName && (
                    <>
                      <bdi>{link.otherParty.agencyName}</bdi>
                      {link.status === "active" && (
                        <span aria-hidden="true"> · </span>
                      )}
                    </>
                  )}
                  {/* A pending request says so in the line above. */}
                  {link.status === "active" && copy.active}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {link.viewerIs === "student" && link.status === "pending" ? (
                  <>
                    <Button
                      disabled={pending}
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
                    onClick={() =>
                      call(`/api/v1/agent-links/${link.id}`, {
                        action: "revoke",
                      })
                    }
                  >
                    {copy.remove}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
