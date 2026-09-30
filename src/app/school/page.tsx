import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { APPLICATION_STATUS_LABEL } from "@/components/journey/journey-labels";
import { Container } from "@/components/ui/container";
import { formatMoney } from "@/lib/format-money";
import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import type { ApplicationStatus } from "@/server/domain/enums";
import { requireUser } from "@/server/auth/context";
import { ApplicationService } from "@/server/services/application.service";
import { MessagingService } from "@/server/services/messaging.service";
import { SchoolClaimsService } from "@/server/services/school-claims.service";

export async function generateMetadata(): Promise<Metadata> {
  return { title: COPY[await currentLocale()].metaTitle };
}
export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();
const messagingService = new MessagingService();
const schoolClaims = new SchoolClaimsService();

const COPY = {
  en: {
    metaTitle: "School dashboard",
    title: "Applications",
    pendingTitle: "Waiting for approval",
    pendingBody:
      "Before a school account can see or answer applications, Bridge Knowledge confirms that it really belongs to the school. You will see applications here once your claim is approved.",
    claimStatus: {
      pending: "Waiting for approval",
      active: "Approved",
      rejected: "Not approved",
    },
    rejectedNote:
      "If this is a mistake, contact the school's own admissions office and ask them to get in touch with Bridge Knowledge.",
    noSchoolTitle: "No school linked to this account",
    noSchoolBody:
      "School accounts are linked to a listing when they register. Create a new account, choose “I represent a school”, and pick your school.",
    none: "No applications yet.",
    count: (n: number) =>
      `${n} ${n === 1 ? "application" : "applications"} across every stage.`,
    groups: {
      new: "New",
      review: "In review",
      offer: "Offer sent",
      enrolling: "Enrolling",
      enrolled: "Enrolled",
      closed: "Closed",
    },
  },
  ar: {
    metaTitle: "لوحة المعهد",
    title: "الطلبات",
    pendingTitle: "بانتظار الموافقة",
    pendingBody:
      "قبل ما يقدر حساب المعهد يشوف الطلبات أو يرد عليها، بريدج نولدج تتأكد إنه فعلًا تابع للمعهد. بتظهر لك الطلبات هنا أول ما تنقبل مطالبتك.",
    claimStatus: {
      pending: "بانتظار الموافقة",
      active: "مقبولة",
      rejected: "ما انقبلت",
    },
    rejectedNote:
      "إذا تشوف إن فيه خطأ، تواصل مع مكتب القبول في المعهد نفسه واطلب منهم يتواصلون مع بريدج نولدج.",
    noSchoolTitle: "هذا الحساب مو مربوط بمعهد",
    noSchoolBody:
      "حسابات المعاهد تنربط بالمعهد وقت التسجيل. أنشئ حساب جديد، واختر “أنا أمثّل معهد”، وحدد معهدك.",
    none: "ما فيه طلبات للحين.",
    count: (n: number) =>
      `${arabicCount(n, ARABIC_NOUNS.application)} في كل المراحل.`,
    groups: {
      new: "جديدة",
      review: "قيد المراجعة",
      offer: "انرسل العرض",
      enrolling: "قيد التسجيل",
      enrolled: "مسجّلين",
      closed: "مغلقة",
    },
  },
} satisfies Record<Locale, unknown>;

type GroupKey = keyof (typeof COPY)["en"]["groups"];

/**
 * Statuses grouped into columns, in the order applications move through
 * them. `key` doubles as the heading's id: the English heading used to, and
 * "group-In review" has a space in it, which `aria-labelledby` reads as two
 * ids, so those sections had no accessible name.
 *
 * `draft` is in no group on purpose: a draft has not been sent to the school.
 */
const GROUPS: { key: GroupKey; statuses: ApplicationStatus[] }[] = [
  { key: "new", statuses: ["submitted"] },
  {
    key: "review",
    statuses: ["under_review", "awaiting_documents", "conditional_offer"],
  },
  { key: "offer", statuses: ["offer_issued"] },
  {
    key: "enrolling",
    statuses: ["offer_accepted", "payment_pending", "confirmed"],
  },
  { key: "enrolled", statuses: ["enrolled"] },
  { key: "closed", statuses: ["rejected", "withdrawn", "cancelled"] },
];

export default async function SchoolDashboardPage() {
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  if (actor.kind !== "user") redirect("/login?next=/school");
  const copy = COPY[locale];
  const statusLabel = APPLICATION_STATUS_LABEL[locale].school;

  const user = requireUser(actor);
  if (user.role !== "school") redirect("/dashboard");

  if (user.schoolIds.length === 0) {
    // No approved claim. Most often a claim is waiting for an administrator
    // (D-0022); the account sees exactly where each of its claims stands,
    // rather than an empty page that looks broken.
    const claims = await schoolClaims.listForActor(actor);
    const hasPending = claims.some((claim) => claim.status === "pending");
    const isAr = locale === "ar";
    return (
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
        <Container className="py-12 sm:py-16">
          <h1 className="text-ink text-2xl font-bold tracking-tight">
            {hasPending ? copy.pendingTitle : copy.noSchoolTitle}
          </h1>
          <p className="text-ink-muted mt-2 max-w-xl text-base">
            {hasPending ? copy.pendingBody : copy.noSchoolBody}
          </p>
          {claims.length > 0 && (
            <ul className="mt-8 max-w-xl space-y-3">
              {claims.map((claim) => (
                <li
                  key={claim.id}
                  className="border-border-subtle bg-surface-raised rounded-token-lg border p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-ink font-semibold">
                      <bdi>{claim.school.name}</bdi>
                    </p>
                    <span className="border-border-subtle text-ink-muted rounded-token border px-2 py-0.5 text-xs font-medium">
                      {copy.claimStatus[claim.status]}
                    </span>
                  </div>
                  <p className="text-ink-muted text-sm">
                    {isAr
                      ? `${claim.school.cityNameAr ?? claim.school.cityNameEn}، ${claim.school.countryNameAr ?? claim.school.countryNameEn}`
                      : `${claim.school.cityNameEn}, ${claim.school.countryNameEn}`}
                  </p>
                  {claim.status === "rejected" && (
                    <p className="text-ink-muted mt-2 text-sm">
                      {copy.rejectedNote}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Container>
      </main>
    );
  }

  const applications = await applicationService.listForActor(actor);
  const unread = await messagingService.unreadCounts(
    actor,
    applications.map((application) => application.id),
  );

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-2 text-base">
          {applications.length === 0
            ? copy.none
            : copy.count(applications.length)}
        </p>

        <div className="mt-8 space-y-10">
          {GROUPS.map((group) => {
            const items = applications.filter((a) =>
              group.statuses.includes(a.status),
            );
            if (items.length === 0) return null;

            return (
              <section key={group.key} aria-labelledby={`group-${group.key}`}>
                <h2
                  id={`group-${group.key}`}
                  className="text-ink-muted text-sm font-semibold tracking-wide uppercase"
                >
                  {copy.groups[group.key]}{" "}
                  <span className="tabular-nums">({items.length})</span>
                </h2>
                <ul className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((application) => (
                    <li key={application.id}>
                      <Link
                        href={`/applications/${application.id}`}
                        className="border-border-subtle bg-surface-raised hover:border-primary rounded-token-lg block border p-4 transition-colors"
                      >
                        <p className="text-ink-muted text-xs tracking-wide uppercase">
                          {application.reference}
                        </p>
                        <p className="text-ink mt-1 font-semibold">
                          {application.student.firstName}{" "}
                          {application.student.lastName}
                        </p>
                        <p className="text-ink-muted text-sm">
                          {application.course.name}
                        </p>
                        <p className="text-ink-muted text-sm">
                          {statusLabel[application.status]}
                        </p>
                        <NewMessagesBadge
                          count={unread.get(application.id) ?? 0}
                          locale={locale}
                        />
                        {application.quotedTotalMinor !== null && (
                          <p className="text-ink mt-2 text-sm font-semibold tabular-nums">
                            {formatMoney(
                              application.quotedTotalMinor,
                              application.quotedCurrency,
                              locale,
                            )}
                          </p>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </Container>
    </main>
  );
}

/**
 * "2 new messages" on an application card, or nothing. A filled pill (the
 * one filled element on the card) so it is findable at a glance, and a
 * visually complete phrase so it never depends on colour alone.
 */
function NewMessagesBadge({
  count,
  locale,
}: {
  count: number;
  locale: Locale;
}) {
  if (count === 0) return null;
  return (
    <span className="bg-primary text-ink-inverted rounded-token inline-block px-2 py-0.5 text-xs font-semibold">
      {locale === "ar"
        ? arabicCount(count, ARABIC_NOUNS.newMessage)
        : `${count} new ${count === 1 ? "message" : "messages"}`}
    </span>
  );
}
