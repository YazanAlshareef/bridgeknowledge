import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Container } from "@/components/ui/container";
import { formatMoney } from "@/lib/format-money";
import { currentActor } from "@/lib/current-actor";
import { requireUser } from "@/server/auth/context";
import { ApplicationService } from "@/server/services/application.service";

export const metadata: Metadata = { title: "School dashboard" };
export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();

/** A short, readable label for each application status. */
const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  submitted: "New — awaiting review",
  under_review: "Under review",
  awaiting_documents: "Awaiting documents",
  conditional_offer: "Conditional offer made",
  offer_issued: "Offer issued",
  offer_accepted: "Offer accepted",
  payment_pending: "Payment pending",
  confirmed: "Confirmed",
  enrolled: "Enrolled",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  cancelled: "Cancelled",
};

/** Statuses grouped into columns, in the order applications move through them. */
const GROUPS: { heading: string; statuses: string[] }[] = [
  { heading: "New", statuses: ["submitted"] },
  {
    heading: "In review",
    statuses: ["under_review", "awaiting_documents", "conditional_offer"],
  },
  { heading: "Offer sent", statuses: ["offer_issued"] },
  {
    heading: "Enrolling",
    statuses: ["offer_accepted", "payment_pending", "confirmed"],
  },
  { heading: "Enrolled", statuses: ["enrolled"] },
  { heading: "Closed", statuses: ["rejected", "withdrawn", "cancelled"] },
];

export default async function SchoolDashboardPage() {
  const actor = await currentActor();
  if (actor.kind !== "user") redirect("/login?next=/school");

  const user = requireUser(actor);
  if (user.role !== "school") redirect("/dashboard");

  if (user.schoolIds.length === 0) {
    // Registration requires picking a school, so this means the account was
    // created by some other route than the one this product offers — an
    // honest empty state rather than a page that silently shows nothing.
    return (
      <main lang="en" dir="ltr" className="flex flex-1 flex-col">
        <Container className="py-12 sm:py-16">
          <h1 className="text-ink text-2xl font-bold tracking-tight">
            No school linked to this account
          </h1>
          <p className="text-ink-muted mt-2 max-w-lg text-base">
            This account isn&rsquo;t attached to a school yet. Contact support
            to have a school listing linked to it.
          </p>
        </Container>
      </main>
    );
  }

  const applications = await applicationService.listForActor(actor);

  return (
    <main lang="en" dir="ltr" className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          Applications
        </h1>
        <p className="text-ink-muted mt-2 text-base">
          {applications.length === 0
            ? "No applications yet."
            : `${applications.length} application${applications.length === 1 ? "" : "s"} across every stage.`}
        </p>

        <div className="mt-8 space-y-10">
          {GROUPS.map((group) => {
            const items = applications.filter((a) =>
              group.statuses.includes(a.status),
            );
            if (items.length === 0) return null;

            return (
              <section
                key={group.heading}
                aria-labelledby={`group-${group.heading}`}
              >
                <h2
                  id={`group-${group.heading}`}
                  className="text-ink-muted text-sm font-semibold tracking-wide uppercase"
                >
                  {group.heading}{" "}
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
                          {STATUS_LABEL[application.status] ??
                            application.status}
                        </p>
                        {application.quotedTotalMinor !== null && (
                          <p className="text-ink mt-2 text-sm font-semibold tabular-nums">
                            {formatMoney(
                              application.quotedTotalMinor,
                              application.quotedCurrency,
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
