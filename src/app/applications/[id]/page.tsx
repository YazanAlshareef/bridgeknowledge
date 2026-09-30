import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { Container } from "@/components/ui/container";
import { JourneyTimeline } from "@/components/journey/JourneyTimeline";
import { MessageThread } from "@/components/journey/MessageThread";
import { formatMoney } from "@/lib/format-money";
import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import { AppError } from "@/server/errors";
import { ApplicationService } from "@/server/services/application.service";
import {
  MESSAGE_MAX_LENGTH,
  MessagingService,
} from "@/server/services/messaging.service";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await currentLocale()) === "ar" ? "الطلب" : "Application" };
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
    quoteNoteSchool:
      "This is the price quoted to the applicant when they applied. A later change to the course's published price does not change what they were quoted.",
    quoteNoteApplicant:
      "This is the price you were quoted when you applied. A later change to the school’s published prices does not change what you were quoted.",
    journeySchool: "Application journey",
    journeyApplicant: "Your journey",
    messages: "Messages",
  },
  ar: {
    backSchool: "الطلبات",
    backApplicant: "لوحتي",
    quotedTotal: "السعر المعروض عليك",
    quotedTotalSchool: "السعر المعروض على المتقدّم",
    quoteNoteSchool:
      "هذا السعر اللي انعرض على المتقدّم وقت ما قدّم. أي تغيير بعدها في سعر الدورة ما يغيّر اللي انعرض عليه.",
    quoteNoteApplicant:
      "هذا السعر اللي انعرض عليك وقت ما قدّمت. أي تغيير بعدها في أسعار المعهد ما يغيّر اللي انعرض عليك.",
    journeySchool: "مراحل الطلب",
    journeyApplicant: "رحلتك",
    messages: "الرسائل",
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

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-3xl py-8 sm:py-12">
        <Link
          href={isSchool ? "/school" : "/dashboard"}
          className="text-ink-muted hover:text-ink text-sm"
        >
          <span aria-hidden="true" className="inline-block rtl:rotate-180">
            ←
          </span>{" "}
          {isSchool ? copy.backSchool : copy.backApplicant}
        </Link>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-ink-muted text-sm tracking-wide uppercase">
              {application.reference}
            </p>
            <h1 className="text-ink mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {isSchool
                ? `${application.student.firstName} ${application.student.lastName}`
                : application.school.name}
            </h1>
            <p className="text-ink-muted mt-1 text-base">
              {isSchool
                ? `${application.course.name} · ${application.school.name}`
                : `${application.course.name} · ${(isAr ? application.city.nameAr : null) ?? application.city.nameEn}${isAr ? "، " : ", "}${(isAr ? application.country.nameAr : null) ?? application.country.nameEn}`}
            </p>
          </div>
          {application.quotedTotalMinor !== null && (
            <div className="border-border-subtle bg-surface-muted rounded-token-lg border p-4 text-end">
              <span className="text-ink-muted block text-sm">
                {isSchool ? copy.quotedTotalSchool : copy.quotedTotal}
              </span>
              <span className="text-ink text-lg font-semibold tabular-nums">
                {formatMoney(
                  application.quotedTotalMinor,
                  application.quotedCurrency,
                  locale,
                )}
              </span>
            </div>
          )}
        </div>

        <p className="border-border-subtle bg-surface-muted text-ink-muted rounded-token mt-6 border p-4 text-sm">
          {isSchool ? copy.quoteNoteSchool : copy.quoteNoteApplicant}
        </p>

        <h2 className="text-ink mt-10 text-xl font-semibold tracking-tight">
          {isSchool ? copy.journeySchool : copy.journeyApplicant}
        </h2>
        <div className="mt-4">
          <JourneyTimeline
            application={application}
            viewerRole={actor.role}
            locale={locale}
          />
        </div>

        <section aria-labelledby="messages-heading" className="mt-12">
          <h2
            id="messages-heading"
            className="text-ink text-xl font-semibold tracking-tight"
          >
            {copy.messages}
          </h2>
          <div className="mt-4">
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
      </Container>
    </main>
  );
}
