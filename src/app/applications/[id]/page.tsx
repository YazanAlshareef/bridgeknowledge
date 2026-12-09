import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { QuoteBlock } from "@/components/application/QuotedTotal";
import { StatusBadge } from "@/components/application/StatusBadge";
import { COURSE_COPY } from "@/components/discovery/course-copy";
import { ApplicationProgress } from "@/components/application/ApplicationProgress";
import { PROGRESS_COPY } from "@/components/application/progress-copy";
import { Reassurance } from "@/components/home/Reassurance";
import { JourneyTimeline } from "@/components/journey/JourneyTimeline";
import { MessageThread } from "@/components/journey/MessageThread";
import { APPLICATION_STATUS_LABEL } from "@/components/journey/journey-labels";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { FactList, type Fact } from "@/components/ui/fact-list";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { currentActor } from "@/lib/current-actor";
import { intlLocale, type Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import { AppError } from "@/server/errors";
import { ApplicationService } from "@/server/services/application.service";
import {
  MESSAGE_MAX_LENGTH,
  MessagingService,
} from "@/server/services/messaging.service";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await currentLocale()) === "ar" ? "الطلب" : "Application",
    robots: NO_INDEX,
  };
}
export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();
const messagingService = new MessagingService();

// Props are typed explicitly rather than via Next's generated `PageProps`, so
// `tsc --noEmit` does not require a prior build to succeed.
type Props = { params: Promise<{ id: string }> };

const COPY = {
  en: {
    backSchool: "Applications",
    backApplicant: "Dashboard",
    quotedTotal: "Quoted total",
    quotedTotalSchool: "Quoted total",
    priceToConfirm: "Price to be confirmed by the school",
    priceToConfirmSchool:
      "No total stored: confirm the price with the applicant",
    quoteNoteSchool:
      "This is the price quoted to the applicant when they applied. A later change to the course's published price does not change what they were quoted.",
    quoteNoteApplicant:
      "This is the price you were quoted when you applied. A later change to the school’s published prices does not change what you were quoted.",
    journeySchool: "Application journey",
    journeyApplicant: "Your journey",
    messages: "Messages",
    length: "Length",
    starts: "Starts",
  },
  ar: {
    backSchool: "الطلبات",
    backApplicant: "لوحتي",
    quotedTotal: "السعر المعروض عليك",
    quotedTotalSchool: "السعر المعروض على مقدّم الطلب",
    priceToConfirm: "السعر يؤكده المعهد",
    priceToConfirmSchool: "لا يوجد إجمالي محفوظ: أكّد السعر مع مقدّم الطلب",
    quoteNoteSchool:
      "هذا هو السعر الذي عُرض على مقدّم الطلب وقت التقديم. أي تغيير لاحق في سعر الدورة لا يغيّر ما عُرض عليه.",
    quoteNoteApplicant:
      "هذا هو السعر الذي عُرض عليك وقت التقديم. أي تغيير لاحق في أسعار المعهد لا يغيّر ما عُرض عليك.",
    journeySchool: "مراحل الطلب",
    journeyApplicant: "مسار طلبك",
    messages: "الرسائل",
    length: "المدة",
    starts: "تاريخ البدء",
  },
} satisfies Record<Locale, Record<string, string>>;

export default async function ApplicationDetailPage({ params }: Props) {
  const { id } = await params;
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  if (actor.kind !== "user") redirect(`/login?next=/applications/${id}`);
  const copy = COPY[locale];
  const isAr = locale === "ar";

  let application;
  let messages;
  try {
    // Both calls apply the same access rule, so either can be the one that
    // reports "not found"; running them together saves a round trip.
    [application, messages] = await Promise.all([
      applicationService.getById(actor, id),
      messagingService.listForApplication(actor, id),
    ]);
  } catch (caught) {
    // `not_found` covers both "no such application" and "not yours" —
    // distinguishing them would confirm to a stranger that an id exists.
    if (caught instanceof AppError && caught.code === "not_found") notFound();
    throw caught;
  }

  const isSchool = actor.role === "school";
  const statusLabel =
    APPLICATION_STATUS_LABEL[locale][isSchool ? "school" : "applicant"][
      application.status
    ];

  // What was applied for: the weeks and the start date the application kept.
  const facts: Fact[] = [];
  // The weeks are already in the quote block's "For N weeks"; say them here
  // only when there is no quote to carry them.
  if (
    application.durationWeeks !== null &&
    application.quotedTotalMinor === null
  ) {
    facts.push({
      label: copy.length,
      value: COURSE_COPY[locale].apply.weeksLabel(application.durationWeeks),
    });
  }
  if (application.intendedStartDate) {
    facts.push({
      label: copy.starts,
      // A calendar date (YYYY-MM-DD) parses as UTC midnight, so it is
      // formatted in UTC too; otherwise a reader west of UTC sees the day
      // before.
      value: new Date(application.intendedStartDate).toLocaleDateString(
        intlLocale(locale),
        { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
      ),
    });
  }

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <div className="mx-auto max-w-3xl">
          <Breadcrumbs
            locale={locale}
            items={[
              {
                label: isSchool ? copy.backSchool : copy.backApplicant,
                href: isSchool ? "/school" : "/dashboard",
              },
              { label: application.reference },
            ]}
          />

          <div className="mt-4 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <Heading level={1} className="wrap-anywhere">
                {isSchool
                  ? `${application.student.firstName} ${application.student.lastName}`
                  : application.school.name}
              </Heading>
              <p className="text-ink-muted mt-2 text-base wrap-anywhere">
                {isSchool
                  ? `${application.course.name} · ${application.school.name}`
                  : `${application.course.name} · ${(isAr ? application.city.nameAr : null) ?? application.city.nameEn}${isAr ? "، " : ", "}${(isAr ? application.country.nameAr : null) ?? application.country.nameEn}`}
              </p>
              <div className="mt-3">
                <StatusBadge status={application.status} label={statusLabel} />
              </div>
            </div>
            {application.quotedTotalMinor !== null && (
              // The figure stored when the application was submitted, never
              // the catalogue's price today.
              <QuoteBlock
                label={isSchool ? copy.quotedTotalSchool : copy.quotedTotal}
                quoted={{
                  amountMinor: application.quotedTotalMinor,
                  currency: application.quotedCurrency,
                  weeks: application.durationWeeks,
                }}
                locale={locale}
              />
            )}
            {application.quotedTotalMinor === null && (
              // Indicative quote: no total is stored, so none is shown.
              <p className="border-line bg-surface text-ink rounded-card border p-5 text-base font-medium sm:shrink-0 lg:min-w-64">
                {isSchool ? copy.priceToConfirmSchool : copy.priceToConfirm}
              </p>
            )}
          </div>

          {facts.length > 0 && (
            <FactList items={facts} columns={3} className="mt-6" />
          )}

          {application.quotedTotalMinor !== null && (
            <p className="bg-surface-sunken text-ink-muted rounded-control mt-6 flex gap-3 p-4 text-sm">
              <Icon name="info" size={18} className="mt-0.5" />
              <span>
                {isSchool ? copy.quoteNoteSchool : copy.quoteNoteApplicant}
              </span>
            </p>
          )}

          {!isSchool && application.status === "draft" && (
            <div className="mt-10">
              <Reassurance
                locale={locale}
                id="reassurance-heading"
                inline
                variant="draft"
              />
            </div>
          )}

          <section aria-labelledby="progress-heading" className="mt-12">
            <Heading level={2} size="h3" id="progress-heading">
              {PROGRESS_COPY[locale].heading}
            </Heading>
            <div className="mt-5">
              <ApplicationProgress
                status={application.status}
                locale={locale}
                showNext={!isSchool}
              />
            </div>
          </section>

          <section aria-labelledby="journey-heading" className="mt-12">
            <Heading level={2} size="h3" id="journey-heading">
              {isSchool ? copy.journeySchool : copy.journeyApplicant}
            </Heading>
            <div className="mt-5">
              <JourneyTimeline
                application={application}
                viewerRole={actor.role}
                locale={locale}
              />
            </div>
          </section>

          <section aria-labelledby="messages-heading" className="mt-12">
            <Heading level={2} size="h3" id="messages-heading">
              {copy.messages}
            </Heading>
            <div className="mt-5">
              <MessageThread
                applicationId={application.id}
                initialMessages={messages}
                viewerSide={isSchool ? "school" : "applicant"}
                counterpartName={
                  isSchool
                    ? `${application.student.firstName} ${application.student.lastName}`
                    : application.school.name
                }
                maxLength={MESSAGE_MAX_LENGTH}
                locale={locale}
                isDraft={application.status === "draft"}
              />
            </div>
          </section>
        </div>
      </Container>
    </main>
  );
}
