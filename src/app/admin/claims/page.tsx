import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { ClaimDecision } from "@/components/admin/ClaimDecision";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { Heading } from "@/components/ui/heading";
import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import { SchoolClaimsService } from "@/server/services/school-claims.service";
import { NO_INDEX } from "@/lib/seo";

export const dynamic = "force-dynamic";

const claims = new SchoolClaimsService();

/** Where focus goes once a decision has been made and its card has left. */
const HEADING_ID = "claims-title";

/** A name inside a sentence, isolated so it cannot reorder Arabic around it. */
const isolate = (name: string) => `\u2068${name}\u2069`;

const COPY = {
  en: {
    title: "School claims",
    lead: "Each account below says it acts for the school named. Approve only once you have confirmed that with the school itself, through its own website or admissions office, not through the account. Approval lets the account see and answer that school's applications.",
    none: "No claims are waiting.",
    claimedBy: "Claimed by",
    on: "on",
    approve: "Approve",
    reject: "Reject",
    saving: "Saving…",
    failed: "That decision could not be saved. Try again.",
    cancel: "Cancel",
    approveTitle: "Approve this claim?",
    approveBody:
      "This lets the account see and answer that school's applications. Approve only if the school itself confirmed the account is theirs.",
    rejectTitle: "Reject this claim?",
    rejectBody:
      "The account will not see that school's applications. The claim leaves this list.",
    schoolLabel: "School",
    accountLabel: "Account",
    approved: (school: string) => `Approved the claim for ${school}.`,
    rejected: (school: string) => `Rejected the claim for ${school}.`,
  },
  ar: {
    title: "مطالبات المعاهد",
    lead: "كل حساب هنا يقول إنه يمثّل المعهد المذكور. لا توافق إلا بعد ما تتأكد من المعهد نفسه، عن طريق موقعه أو مكتب القبول فيه، مو عن طريق الحساب. الموافقة تخلي الحساب يشوف طلبات المعهد ويرد عليها.",
    none: "ما فيه مطالبات بانتظار قرار.",
    claimedBy: "مقدّمة من",
    on: "بتاريخ",
    approve: "وافق",
    reject: "ارفض",
    saving: "جاري الحفظ…",
    failed: "ما قدرنا نحفظ القرار. حاول مرة ثانية.",
    cancel: "إلغاء",
    approveTitle: "توافق على هذي المطالبة؟",
    approveBody:
      "الموافقة تخلي الحساب يشوف طلبات هذا المعهد ويرد عليها. وافق بس إذا المعهد نفسه أكّد إن الحساب تابع له.",
    rejectTitle: "ترفض هذي المطالبة؟",
    rejectBody:
      "الحساب ما بيشوف طلبات هذا المعهد، والمطالبة تطلع من هذي القائمة.",
    schoolLabel: "المعهد",
    accountLabel: "الحساب",
    approved: (school: string) => `تمت الموافقة على مطالبة ${school}.`,
    rejected: (school: string) => `تم رفض مطالبة ${school}.`,
  },
} satisfies Record<
  Locale,
  Record<string, string | ((school: string) => string)>
>;

export async function generateMetadata(): Promise<Metadata> {
  return { title: COPY[await currentLocale()].title, robots: NO_INDEX };
}

/**
 * The administrator's queue of pending school claims (D-0022).
 *
 * Anyone else gets a 404, not a 403: the page's existence is not something
 * a school or student account needs to learn. The service enforces the same
 * rule on its own, so this check is presentation, not the boundary.
 */
export default async function SchoolClaimsPage() {
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  if (actor.kind !== "user") redirect("/login?next=/admin/claims");
  if (actor.role !== "admin") notFound();

  const copy = COPY[locale];
  const pending = await claims.listPending(actor);
  const dateFormat = new Intl.DateTimeFormat(
    locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB",
    { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
  );

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-3xl py-8 sm:py-12">
        <AdminNav current="claims" locale={locale} />
        <h1
          id={HEADING_ID}
          tabIndex={-1}
          className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal"
        >
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 text-base leading-relaxed">
          {copy.lead}
        </p>

        {pending.length === 0 ? (
          <EmptyState className="mt-8" icon="check" title={copy.none} />
        ) : (
          <ul className="mt-8 space-y-4">
            {pending.map((claim) => (
              <Card as="li" key={claim.id} className="p-5">
                <Heading level={2} size="h3">
                  <bdi>{claim.school.name}</bdi>
                </Heading>
                <p className="text-ink-muted text-sm">
                  {claim.school.cityNameEn}, {claim.school.countryNameEn}
                </p>
                <p className="text-ink-muted mt-3 text-sm">
                  {copy.claimedBy}{" "}
                  <bdi className="text-ink font-medium">
                    {claim.claimant?.email}
                  </bdi>{" "}
                  {copy.on}{" "}
                  <span className="tabular-nums">
                    {dateFormat.format(claim.createdAt)}
                  </span>
                </p>
                <div className="border-line mt-4 border-t pt-4">
                  <ClaimDecision
                    claimId={claim.id}
                    school={claim.school.name}
                    claimant={claim.claimant?.email ?? ""}
                    locale={locale}
                    headingId={HEADING_ID}
                    labels={{
                      approve: copy.approve,
                      reject: copy.reject,
                      saving: copy.saving,
                      failed: copy.failed,
                      cancel: copy.cancel,
                      approveTitle: copy.approveTitle,
                      approveBody: copy.approveBody,
                      rejectTitle: copy.rejectTitle,
                      rejectBody: copy.rejectBody,
                      schoolLabel: copy.schoolLabel,
                      accountLabel: copy.accountLabel,
                      approvedMessage: copy.approved(
                        isolate(claim.school.name),
                      ),
                      rejectedMessage: copy.rejected(
                        isolate(claim.school.name),
                      ),
                    }}
                  />
                </div>
              </Card>
            ))}
          </ul>
        )}
      </Container>
    </main>
  );
}
