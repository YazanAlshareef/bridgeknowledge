import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ApplicationCard } from "@/components/application/ApplicationCard";
import { APPLICATION_STATUS_LABEL } from "@/components/journey/journey-labels";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import { VerifyEmailNotice } from "@/components/auth/AccountEmailForms";
import { currentActor } from "@/lib/current-actor";
import { AccountEmailService } from "@/server/services/account-email.service";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import type { ApplicationStatus } from "@/server/domain/enums";
import { requireUser } from "@/server/auth/context";
import { ApplicationService } from "@/server/services/application.service";
import { MessagingService } from "@/server/services/messaging.service";
import { SchoolClaimsService } from "@/server/services/school-claims.service";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return { title: COPY[await currentLocale()].metaTitle, robots: NO_INDEX };
}
export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();
const messagingService = new MessagingService();
const schoolClaims = new SchoolClaimsService();
const accountEmail = new AccountEmailService();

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
      "قبل ما يقدر حساب المعهد يشوف الطلبات أو يرد عليها، بريدج نولدج تتأكد إنه فعلًا تابع للمعهد. ستظهر لك الطلبات هنا بعد الموافقة على طلب إدارة الصفحة.",
    claimStatus: {
      pending: "بانتظار الموافقة",
      active: "تمت الموافقة",
      rejected: "لم تتم الموافقة",
    },
    rejectedNote:
      "إذا تشوف إن فيه خطأ، تواصل مع مكتب القبول في المعهد نفسه واطلب منهم يتواصلون مع بريدج نولدج.",
    noSchoolTitle: "هذا الحساب مو مربوط بمعهد",
    noSchoolBody:
      "حسابات المعاهد تُربط بالمعهد وقت التسجيل. أنشئ حسابًا جديدًا، واختر «حساب معهد»، وحدد معهدك.",
    none: "ما فيه طلبات للحين.",
    count: (n: number) =>
      `${arabicCount(n, ARABIC_NOUNS.application)} في كل المراحل.`,
    groups: {
      new: "جديدة",
      review: "قيد المراجعة",
      offer: "أُرسل العرض",
      enrolling: "قيد الالتحاق",
      enrolled: "ملتحقون",
      closed: "مغلقة",
    },
  },
} satisfies Record<Locale, unknown>;

/** A claim's state, as a Badge tone: the words beside it carry the meaning. */
const CLAIM_TONE: Record<"pending" | "active" | "rejected", BadgeTone> = {
  pending: "warning",
  active: "success",
  rejected: "danger",
};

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
          <Heading level={1}>
            {hasPending ? copy.pendingTitle : copy.noSchoolTitle}
          </Heading>
          <p className="text-ink-muted mt-2 max-w-xl text-base">
            {hasPending ? copy.pendingBody : copy.noSchoolBody}
          </p>
          {claims.length > 0 && (
            <ul className="mt-8 max-w-xl space-y-3">
              {claims.map((claim) => (
                <Card as="li" key={claim.id} className="p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-ink font-semibold wrap-anywhere">
                      <bdi>{claim.school.name}</bdi>
                    </p>
                    <Badge tone={CLAIM_TONE[claim.status]}>
                      {copy.claimStatus[claim.status]}
                    </Badge>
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
                </Card>
              ))}
            </ul>
          )}
        </Container>
      </main>
    );
  }

  const applications = await applicationService.listForActor(actor);
  const needsVerification = await accountEmail.needsVerification(actor);
  const unread = await messagingService.unreadCounts(
    actor,
    applications.map((application) => application.id),
  );

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <Heading level={1}>{copy.title}</Heading>
        <p className="text-ink-muted mt-2 text-base">
          {applications.length === 0
            ? copy.none
            : copy.count(applications.length)}
        </p>

        {needsVerification && (
          <div className="mt-6">
            <VerifyEmailNotice locale={locale} />
          </div>
        )}

        <div className="mt-10 space-y-12">
          {GROUPS.map((group) => {
            const items = applications.filter((a) =>
              group.statuses.includes(a.status),
            );
            if (items.length === 0) return null;

            return (
              <section key={group.key} aria-labelledby={`group-${group.key}`}>
                <h2
                  id={`group-${group.key}`}
                  className="text-ink text-lg font-semibold"
                >
                  {copy.groups[group.key]}{" "}
                  <span className="text-ink-muted font-medium tabular-nums">
                    ({items.length})
                  </span>
                </h2>
                <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((application) => (
                    <li key={application.id}>
                      <ApplicationCard
                        href={`/applications/${application.id}`}
                        reference={application.reference}
                        title={`${application.student.firstName} ${application.student.lastName}`}
                        subtitle={application.course.name}
                        status={application.status}
                        statusLabel={statusLabel[application.status]}
                        unread={unread.get(application.id) ?? 0}
                        audience="school"
                        // The figure the applicant was quoted, as stored.
                        quoted={
                          application.quotedTotalMinor !== null
                            ? {
                                amountMinor: application.quotedTotalMinor,
                                currency: application.quotedCurrency,
                                weeks: application.durationWeeks,
                              }
                            : null
                        }
                        locale={locale}
                      />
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
