import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AgentLinks } from "@/components/agents/AgentLinks";
import { ApplicationCard } from "@/components/application/ApplicationCard";
import { DASHBOARD_COPY } from "@/components/dashboard/dashboard-copy";
import { NextStepCard } from "@/components/dashboard/NextStepCard";
import { nextStepFor } from "@/components/dashboard/next-step";
import { SavedSchools } from "@/components/dashboard/SavedSchools";
import { FamilyLinks } from "@/components/family/FamilyLinks";
import { APPLICATION_STATUS_LABEL } from "@/components/journey/journey-labels";
import { EmptyState } from "@/components/ui/empty-state";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { VerifyEmailNotice } from "@/components/auth/AccountEmailForms";
import { currentActor } from "@/lib/current-actor";
import { AccountEmailService } from "@/server/services/account-email.service";
import { currentLocale } from "@/lib/locale-server";
import { requireUser } from "@/server/auth/context";
import { AgentLinksService } from "@/server/services/agent-links.service";
import { ApplicationService } from "@/server/services/application.service";
import { MessagingService } from "@/server/services/messaging.service";
import { GuardianshipService } from "@/server/services/guardianship.service";
import { ShortlistService } from "@/server/services/shortlist.service";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: DASHBOARD_COPY[await currentLocale()].title,
    robots: NO_INDEX,
  };
}
export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();
const messagingService = new MessagingService();
const shortlistService = new ShortlistService();
const guardianshipService = new GuardianshipService();
const agentLinksService = new AgentLinksService();
const accountEmail = new AccountEmailService();

export default async function DashboardPage() {
  const actor = await currentActor();
  if (actor.kind !== "user") redirect("/login?next=/dashboard");

  const user = requireUser(actor);
  // This page is built around a student/parent/agent's own applications and
  // shortlist. A school administers other people's applications instead —
  // that is `/school`, not here.
  if (user.role === "school") redirect("/school");
  // An administrator has no applications of their own; their work is the
  // claims queue.
  if (user.role === "admin") redirect("/admin/claims");

  const [applications, shortlist, locale, needsVerification] =
    await Promise.all([
      applicationService.listForActor(actor),
      shortlistService.list(actor),
      currentLocale(),
      accountEmail.needsVerification(actor),
    ]);
  const copy = DASHBOARD_COPY[locale];
  const statusLabel = APPLICATION_STATUS_LABEL[locale].applicant;
  const familyLinks =
    user.role === "parent" || user.role === "student"
      ? await guardianshipService.listForActor(actor)
      : [];
  const representationLinks =
    user.role === "agent" || user.role === "student"
      ? await agentLinksService.listForActor(actor)
      : [];
  const unread = await messagingService.unreadCounts(
    actor,
    applications.map((application) => application.id),
  );

  // The next step is worked out from what this page already holds. A student
  // is asked to answer a link request; a parent or agent never receives one.
  const nextStep = nextStepFor({
    role: user.role,
    applications,
    unread,
    pendingRequests: {
      family: familyLinks.filter(
        (link) => link.viewerIs === "student" && link.status === "pending",
      ).length,
      representation: representationLinks.filter(
        (link) => link.viewerIs === "student" && link.status === "pending",
      ).length,
    },
    activeLinks:
      user.role === "parent"
        ? familyLinks.filter((link) => link.status === "active").length
        : user.role === "agent"
          ? representationLinks.filter((link) => link.status === "active")
              .length
          : 0,
  });

  const emptyText =
    user.role === "agent"
      ? copy.emptyAgent
      : user.role === "parent"
        ? copy.emptyParent
        : copy.emptyStudent;
  const showsPeople = user.role === "parent" || user.role === "agent";

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <Heading level={1}>{copy.title}</Heading>
        <p className="text-ink-muted mt-2 text-base">
          {copy.signedInAs(copy.roles[user.role])}
        </p>

        {needsVerification && (
          <div className="mt-6">
            <VerifyEmailNotice locale={locale} />
          </div>
        )}

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-12">
          <div className="min-w-0 space-y-12">
            <NextStepCard step={nextStep} role={user.role} locale={locale} />

            <section aria-labelledby="applications-heading">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <Heading level={2} size="h3" id="applications-heading">
                  {copy.applications}
                </Heading>
                <TextLink
                  href="/schools"
                  className="inline-flex min-h-9 items-center gap-1 text-sm font-medium pointer-coarse:min-h-11"
                >
                  {copy.findSchool}
                  <Icon name="arrow-right" size={16} />
                </TextLink>
              </div>

              {applications.length === 0 ? (
                <EmptyState
                  className="mt-4"
                  icon="book-open"
                  headingLevel={3}
                  title={copy.emptyTitle}
                  description={emptyText}
                />
              ) : (
                <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {applications.map((application) => (
                    <li key={application.id}>
                      <ApplicationCard
                        href={`/applications/${application.id}`}
                        reference={application.reference}
                        title={application.school.name}
                        subtitle={application.course.name}
                        // A parent or an agent may hold applications for
                        // several people, so each card says whose it is.
                        forPerson={
                          showsPeople
                            ? copy.forPerson(
                                `${application.student.firstName} ${application.student.lastName}`,
                              )
                            : undefined
                        }
                        status={application.status}
                        statusLabel={statusLabel[application.status]}
                        unread={unread.get(application.id) ?? 0}
                        // The figure stored when it was submitted, never the
                        // catalogue's price today.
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
              )}
            </section>

            {(user.role === "parent" || user.role === "student") && (
              <section
                aria-labelledby="family-heading"
                id="family"
                tabIndex={-1}
                className="focus:outline-none"
              >
                <Heading level={2} size="h3" id="family-heading">
                  {copy.family}
                </Heading>
                <div className="mt-3">
                  <FamilyLinks
                    links={familyLinks}
                    viewerRole={user.role}
                    locale={locale}
                  />
                </div>
              </section>
            )}

            {(user.role === "agent" || user.role === "student") && (
              <section
                aria-labelledby="representation-heading"
                id="representation"
                tabIndex={-1}
                className="focus:outline-none"
              >
                <Heading level={2} size="h3" id="representation-heading">
                  {user.role === "agent" ? copy.representing : copy.counsellors}
                </Heading>
                <div className="mt-3">
                  <AgentLinks
                    links={representationLinks}
                    viewerRole={user.role}
                    locale={locale}
                  />
                </div>
              </section>
            )}
          </div>

          {/* Named by the heading inside it (SavedSchools), so the landmark has a name. */}
          <aside aria-labelledby="shortlist-heading" className="min-w-0">
            <SavedSchools entries={shortlist} locale={locale} />
          </aside>
        </div>
      </Container>
    </main>
  );
}
