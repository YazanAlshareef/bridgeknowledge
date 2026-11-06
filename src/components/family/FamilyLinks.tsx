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
import { Select } from "@/components/ui/select";
import type { Locale } from "@/lib/locale";
import type { GuardianRelationship } from "@/server/domain/enums";
import type { GuardianLink } from "@/server/services/guardianship.service";

type Link = Omit<GuardianLink, "createdAt" | "verifiedAt"> & {
  createdAt: Date | string;
  verifiedAt: Date | string | null;
};

const COPY = {
  en: {
    title: "Family",
    parentLead:
      "Link your account to your child's student account. Once they accept, you can see their applications and apply on their behalf.",
    studentLead:
      "A parent or guardian can ask to link to your account. If you accept, they can see your applications and apply for you. You can remove a link at any time.",
    emailLabel: "Your child's email address",
    relationshipLabel: "You are their",
    relationships: {
      parent: "Parent",
      legal_guardian: "Legal guardian",
      other_relative: "Other relative",
    } satisfies Record<GuardianRelationship, string>,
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
    revoked: "Removed",
    wantsToLink: "wants to link to your account",
    accept: "Accept",
    decline: "Decline",
    remove: "Remove link",
    failed: "That did not work. Try again.",
  },
  ar: {
    title: "العائلة",
    parentLead:
      "اربط حسابك بحساب ولدك أو بنتك كطالب. أول ما يقبلون، تقدر تشوف طلباتهم وتقدّم عنهم.",
    studentLead:
      "يمكن لأحد الوالدين أو ولي الأمر أن يطلب ربط حسابه بحسابك. إذا قبلت، يمكنه رؤية طلباتك والتقديم عنك. ويمكنك إزالة الربط في أي وقت.",
    emailLabel: "البريد الإلكتروني لحساب ولدك أو بنتك",
    relationshipLabel: "صلتك بالطالب",
    relationships: {
      parent: "أب أو أم",
      legal_guardian: "ولي أمر نظامي",
      other_relative: "قريب",
    } satisfies Record<GuardianRelationship, string>,
    send: "أرسل الطلب",
    sending: "جارٍ الإرسال…",
    sentBefore: "إذا كان عند ",
    sentAfter:
      " حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق.",
    none: "ما فيه ربط للحين.",
    active: "مربوط",
    pending: "بانتظار ردك",
    revoked: "تمت إزالة الربط",
    wantsToLink: "يبي يربط حسابه بحسابك",
    accept: "اقبل",
    decline: "ارفض",
    remove: "شيل الربط",
    failed: "تعذّر تنفيذ ذلك. حاول مرة أخرى.",
  },
} satisfies Record<Locale, unknown>;

/**
 * The dashboard's family section: a parent asks to link to a student, the
 * student accepts or declines, either can remove the link (D-0023).
 *
 * Everything goes through `/api/v1/guardianships`, and the page is
 * refreshed from the server afterwards rather than patched locally, so what
 * is shown is what was stored.
 */
export function FamilyLinks({
  links,
  viewerRole,
  locale = "en",
}: {
  links: Link[];
  viewerRole: "parent" | "student";
  locale?: Locale;
}) {
  const copy = COPY[locale];
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [relationship, setRelationship] =
    useState<GuardianRelationship>("parent");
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
        {viewerRole === "parent" ? copy.parentLead : copy.studentLead}
      </p>

      {viewerRole === "parent" && (
        <>
          <FormNote locale={locale} className="mt-5" />
          <form
            className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              const sentTo = email.trim();
              void call(
                "/api/v1/guardianships",
                { studentEmail: sentTo, relationship },
                () => {
                  setNotice(sentTo);
                  setEmail("");
                },
              );
            }}
          >
            <Input
              id="family-email"
              type="email"
              label={copy.emailLabel}
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              // Someone else's address, not the visitor's own: nothing to fill in.
              autoComplete="off"
              inputMode="email"
              enterKeyHint="next"
              autoCapitalize="none"
              spellCheck={false}
              dir="ltr"
              className="rtl:text-end"
            />
            <Select
              id="family-relationship"
              label={copy.relationshipLabel}
              required
              autoComplete="off"
              value={relationship}
              onChange={(event) =>
                setRelationship(event.target.value as GuardianRelationship)
              }
            >
              {(Object.keys(copy.relationships) as GuardianRelationship[]).map(
                (value) => (
                  <option key={value} value={value}>
                    {copy.relationships[value]}
                  </option>
                ),
              )}
            </Select>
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
                request={asksStudent ? copy.wantsToLink : undefined}
                meta={copy.relationships[link.relationship]}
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
                          call(`/api/v1/guardianships/${link.id}`, {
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
                          call(`/api/v1/guardianships/${link.id}`, {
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
                        call(`/api/v1/guardianships/${link.id}`, {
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
