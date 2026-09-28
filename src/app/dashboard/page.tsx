import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { APPLICATION_STATUS_LABEL } from "@/components/journey/journey-labels";
import { Container } from "@/components/ui/container";
import { formatMoney } from "@/lib/format-money";
import { currentActor } from "@/lib/current-actor";
import { requireUser } from "@/server/auth/context";
import { ApplicationService } from "@/server/services/application.service";
import { ShortlistService } from "@/server/services/shortlist.service";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();
const shortlistService = new ShortlistService();

const STATUS_LABEL = APPLICATION_STATUS_LABEL.applicant;

export default async function DashboardPage() {
  const actor = await currentActor();
  if (actor.kind !== "user") redirect("/login?next=/dashboard");

  const user = requireUser(actor);
  // This page is built around a student/parent/agent's own applications and
  // shortlist. A school administers other people's applications instead —
  // that is `/school`, not here.
  if (user.role === "school") redirect("/school");

  const [applications, shortlist] = await Promise.all([
    applicationService.listForActor(actor),
    shortlistService.list(actor),
  ]);

  // The same school can be saved twice, for two different courses. The
  // comparison shows it once, so the link counts schools, not entries.
  const savedSchoolCount = new Set(shortlist.map((e) => e.school.id)).size;

  return (
    <main lang="en" dir="ltr" className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          Your dashboard
        </h1>
        <p className="text-ink-muted mt-2 text-base">
          Signed in as {user.role}.
        </p>

        <section aria-labelledby="applications-heading" className="mt-10">
          <div className="flex items-center justify-between">
            <h2
              id="applications-heading"
              className="text-ink text-xl font-semibold tracking-tight"
            >
              Your applications
            </h2>
            <Link
              href="/schools"
              className="text-primary text-sm hover:underline"
            >
              Find a school →
            </Link>
          </div>

          {applications.length === 0 ? (
            <div className="border-border-subtle bg-surface-muted rounded-token-lg mt-4 border p-8 text-center">
              {/* An agent cannot start an application yet (it needs a
                  student to link their account first, which is not built),
                  so telling them to "start one" would send them to a button
                  the server refuses. */}
              <p className="text-ink-muted text-sm">
                {user.role === "agent"
                  ? "Agency accounts can save and compare schools. Applying on a student's behalf needs the student to link their account to yours, which isn't available yet; for now, the student applies from their own account."
                  : "No applications yet. Find a school and start one. It takes a minute."}
              </p>
              <Link href="/schools" className="mt-4 inline-block">
                <Button variant="secondary">Browse schools</Button>
              </Link>
            </div>
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {applications.map((application) => (
                <li key={application.id}>
                  <Link
                    href={`/applications/${application.id}`}
                    className="border-border-subtle bg-surface-raised hover:border-primary rounded-token-lg block border p-5 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-ink-muted text-xs tracking-wide uppercase">
                          {application.reference}
                        </p>
                        <p className="text-ink mt-1 font-semibold">
                          {application.school.name}
                        </p>
                        <p className="text-ink-muted text-sm">
                          {application.course.name}
                        </p>
                      </div>
                      <span className="border-border-subtle rounded-token text-ink-muted shrink-0 border px-2 py-1 text-xs font-medium">
                        {STATUS_LABEL[application.status]}
                      </span>
                    </div>
                    {application.quotedTotalMinor !== null && (
                      <p className="text-ink mt-3 text-sm font-semibold tabular-nums">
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
          )}
        </section>

        <section aria-labelledby="shortlist-heading" className="mt-12">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2
              id="shortlist-heading"
              className="text-ink text-xl font-semibold tracking-tight"
            >
              Saved schools
            </h2>
            {savedSchoolCount >= 2 && (
              <Link
                href="/compare"
                className="text-primary text-sm font-semibold hover:underline"
              >
                Compare saved schools
              </Link>
            )}
          </div>

          {shortlist.length === 0 ? (
            <p className="text-ink-muted mt-4 text-sm">
              Nothing saved yet. Use the save button on a school&rsquo;s page to
              keep track of it here.
            </p>
          ) : (
            <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shortlist.map((entry) => (
                <li key={entry.id}>
                  <Link
                    href={`/schools/${entry.school.slug}`}
                    className="border-border-subtle bg-surface-raised hover:border-primary rounded-token-lg block border p-4 transition-colors"
                  >
                    <p className="text-ink font-medium">{entry.school.name}</p>
                    <p className="text-ink-muted text-sm">
                      {entry.school.cityNameEn}, {entry.school.countryNameEn}
                    </p>
                    {/* Every currency, one per line: showing only the first
                        would hide a school's riyal-priced intake behind its
                        sterling one. */}
                    {entry.prices.map((price) => (
                      <p
                        key={price.currency}
                        className="text-ink-muted mt-2 text-sm tabular-nums"
                      >
                        From{" "}
                        {formatMoney(price.lowestPriceMinor, price.currency)}
                      </p>
                    ))}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Container>
    </main>
  );
}
