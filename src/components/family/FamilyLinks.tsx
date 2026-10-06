"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { FIELD_CLASS, LABEL_CLASS } from "@/components/ui/field";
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
      "ولي أمرك يقدر يطلب يربط حسابه بحسابك. إذا قبلت، يقدر يشوف طلباتك ويقدّم عنك. وتقدر تشيل الربط متى ما تبي.",
    emailLabel: "البريد الإلكتروني لحساب ولدك أو بنتك",
    relationshipLabel: "صلتك فيه",
    relationships: {
      parent: "أب أو أم",
      legal_guardian: "ولي أمر نظامي",
      other_relative: "قريب",
    } satisfies Record<GuardianRelationship, string>,
    send: "أرسل الطلب",
    sending: "جاري الإرسال…",
    sentBefore: "إذا كان عند ",
    sentAfter:
      " حساب طالب، بيشوف طلبك أول ما يسجّل دخوله، ويظهر هنا أول ما يوافق.",
    none: "ما فيه ربط للحين.",
    active: "مربوط",
    revoked: "انشال الربط",
    wantsToLink: "يبي يربط حسابه بحسابك",
    accept: "اقبل",
    decline: "ارفض",
    remove: "شيل الربط",
    failed: "ما زبطت، حاول مرة ثانية.",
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
      <p className="text-ink-muted text-sm leading-relaxed">
        {viewerRole === "parent" ? copy.parentLead : copy.studentLead}
      </p>

      {viewerRole === "parent" && (
        <form
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end"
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
          <div>
            <label htmlFor="family-email" className={LABEL_CLASS}>
              {copy.emailLabel}
            </label>
            <input
              id="family-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="off"
              className={FIELD_CLASS}
            />
          </div>
          <div>
            <label htmlFor="family-relationship" className={LABEL_CLASS}>
              {copy.relationshipLabel}
            </label>
            <select
              id="family-relationship"
              value={relationship}
              onChange={(event) =>
                setRelationship(event.target.value as GuardianRelationship)
              }
              className={FIELD_CLASS}
            >
              {(Object.keys(copy.relationships) as GuardianRelationship[]).map(
                (value) => (
                  <option key={value} value={value}>
                    {copy.relationships[value]}
                  </option>
                ),
              )}
            </select>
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
                      {copy.wantsToLink}
                    </span>
                  )}
                </p>
                <p className="text-ink-muted text-sm">
                  {copy.relationships[link.relationship]}
                  {/* A pending request says so in the line above. */}
                  {link.status === "active" && (
                    <>
                      <span aria-hidden="true"> · </span>
                      {copy.active}
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {link.viewerIs === "student" && link.status === "pending" ? (
                  <>
                    <Button
                      disabled={pending}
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
                    onClick={() =>
                      call(`/api/v1/guardianships/${link.id}`, {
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
