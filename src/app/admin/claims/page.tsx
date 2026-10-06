import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { ClaimDecision } from "@/components/admin/ClaimDecision";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { Heading } from "@/components/ui/heading";
import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import { SchoolClaimsService } from "@/server/services/school-claims.service";

export const dynamic = "force-dynamic";

const claims = new SchoolClaimsService();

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
  },
} satisfies Record<Locale, Record<string, string>>;

export async function generateMetadata(): Promise<Metadata> {
  return { title: COPY[await currentLocale()].title };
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
        <Heading level={1} size="h1">
          {copy.title}
        </Heading>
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
                    labels={{
                      approve: copy.approve,
                      reject: copy.reject,
                      saving: copy.saving,
                      failed: copy.failed,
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
