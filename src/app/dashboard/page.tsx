import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { buttonClassName } from "@/components/ui/button";
import { APPLICATION_STATUS_LABEL } from "@/components/journey/journey-labels";
import { FamilyLinks } from "@/components/family/FamilyLinks";
import { Container } from "@/components/ui/container";
import { formatMoney } from "@/lib/format-money";
import { ARABIC_NOUNS, arabicCount } from "@/lib/arabic-count";
import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import { requireUser } from "@/server/auth/context";
import { ApplicationService } from "@/server/services/application.service";
import { MessagingService } from "@/server/services/messaging.service";
import { GuardianshipService } from "@/server/services/guardianship.service";
import { ShortlistService } from "@/server/services/shortlist.service";

export async function generateMetadata(): Promise<Metadata> {
  return { title: COPY[await currentLocale()].title };
}
export const dynamic = "force-dynamic";

const applicationService = new ApplicationService();
const messagingService = new MessagingService();
const shortlistService = new ShortlistService();
const guardianshipService = new GuardianshipService();

const COPY = {
  en: {
    title: "Your dashboard",
    signedInAs: (role: string) => `Signed in as ${role}.`,
    roles: {
      student: "a student",
      parent: "a parent",
      agent: "an agent",
      admin: "an administrator",
      school: "a school",
    },
    applications: "Your applications",
    findSchool: "Find a school",
    agentEmpty:
      "Agency accounts can save and compare schools. Applying on a student's behalf needs the student to link their account to yours, which isn't available yet; for now, the student applies from their own account.",
    empty:
      "No applications yet. Find a school and start one. It takes a minute.",
    browse: "Browse schools",
    saved: "Saved schools",
    family: "Family",
    forPerson: (name: string) => `For ${name}`,
    compare: "Compare saved schools",
    savedEmpty:
      "Nothing saved yet. Use the save button on a school’s page to keep track of it here.",
    from: "From",
  },
  ar: {
    title: "لوحتي",
    signedInAs: (role: string) => `مسجّل الدخول ${role}.`,
    roles: {
      student: "كطالب",
      parent: "كولي أمر",
      agent: "كوكيل",
      admin: "كمشرف",
      school: "كمعهد",
    },
    applications: "طلباتك",
    findSchool: "دوّر على معهد",
    agentEmpty:
      "حسابات الوكالات تقدر تحفظ المعاهد وتقارن بينها. التقديم نيابة عن طالب يحتاج الطالب يربط حسابه بحسابك، وهذا مو متاح للحين، فالطالب يقدّم من حسابه.",
    empty: "ما عندك طلبات للحين. دوّر على معهد وابدأ طلبك، ما ياخذ إلا دقيقة.",
    browse: "تصفح المعاهد",
    saved: "المعاهد المحفوظة",
    family: "العائلة",
    forPerson: (name: string) => `باسم ${name}`,
    compare: "قارن المعاهد المحفوظة",
    savedEmpty:
      "ما حفظت شي للحين. استخدم زر الحفظ في صفحة المعهد عشان يظهر هنا.",
    from: "يبدأ من",
  },
} satisfies Record<Locale, unknown>;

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

  const [applications, shortlist, locale] = await Promise.all([
    applicationService.listForActor(actor),
    shortlistService.list(actor),
    currentLocale(),
  ]);
  const copy = COPY[locale];
  const isAr = locale === "ar";
  const statusLabel = APPLICATION_STATUS_LABEL[locale].applicant;
  const familyLinks =
    user.role === "parent" || user.role === "student"
      ? await guardianshipService.listForActor(actor)
      : [];
  const unread = await messagingService.unreadCounts(
    actor,
    applications.map((application) => application.id),
  );

  // The same school can be saved twice, for two different courses. The
  // comparison shows it once, so the link counts schools, not entries.
  const savedSchoolCount = new Set(shortlist.map((e) => e.school.id)).size;

  return (
    <main className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <h1 className="text-ink text-2xl font-bold tracking-tight sm:text-3xl">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-2 text-base">
          {copy.signedInAs(copy.roles[user.role])}
        </p>

        <section aria-labelledby="applications-heading" className="mt-10">
          <div className="flex items-center justify-between">
            <h2
              id="applications-heading"
              className="text-ink text-xl font-semibold tracking-tight"
            >
              {copy.applications}
            </h2>
            <Link
              href="/schools"
              className="text-primary text-sm hover:underline"
            >
              {copy.findSchool}{" "}
              <span aria-hidden="true" className="inline-block rtl:rotate-180">
                →
              </span>
            </Link>
          </div>

          {applications.length === 0 ? (
            <div className="border-border-subtle bg-surface-muted rounded-token-lg mt-4 border p-8 text-center">
              {/* An agent cannot start an application yet (it needs a
                  student to link their account first, which is not built),
                  so telling them to "start one" would send them to a button
                  the server refuses. */}
              <p className="text-ink-muted text-sm">
                {user.role === "agent" ? copy.agentEmpty : copy.empty}
              </p>
              <Link
                href="/schools"
                className={buttonClassName("secondary", "mt-4")}
              >
                {copy.browse}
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
                        {/* A parent may hold applications for several
                            people (themselves and linked children), so
                            each card says whose it is. */}
                        {user.role === "parent" && (
                          <p className="text-ink-muted text-sm">
                            {copy.forPerson(
                              `${application.student.firstName} ${application.student.lastName}`,
                            )}
                          </p>
                        )}
                      </div>
                      <span className="border-border-subtle rounded-token text-ink-muted shrink-0 border px-2 py-1 text-xs font-medium">
                        {statusLabel[application.status]}
                      </span>
                    </div>
                    <div className="mt-2">
                      <NewMessagesBadge
                        count={unread.get(application.id) ?? 0}
                        locale={locale}
                      />
                    </div>
                    {application.quotedTotalMinor !== null && (
                      <p className="text-ink mt-3 text-sm font-semibold tabular-nums">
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
          )}
        </section>

        {(user.role === "parent" || user.role === "student") && (
          <section aria-labelledby="family-heading" className="mt-12">
            <h2
              id="family-heading"
              className="text-ink text-xl font-semibold tracking-tight"
            >
              {copy.family}
            </h2>
            <div className="mt-3">
              <FamilyLinks
                links={familyLinks}
                viewerRole={user.role}
                locale={locale}
              />
            </div>
          </section>
        )}

        <section aria-labelledby="shortlist-heading" className="mt-12">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2
              id="shortlist-heading"
              className="text-ink text-xl font-semibold tracking-tight"
            >
              {copy.saved}
            </h2>
            {savedSchoolCount >= 2 && (
              <Link
                href="/compare"
                className="text-primary text-sm font-semibold hover:underline"
              >
                {copy.compare}
              </Link>
            )}
          </div>

          {shortlist.length === 0 ? (
            <p className="text-ink-muted mt-4 text-sm">{copy.savedEmpty}</p>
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
                      {isAr
                        ? `${entry.school.cityNameAr ?? entry.school.cityNameEn}، ${entry.school.countryNameAr ?? entry.school.countryNameEn}`
                        : `${entry.school.cityNameEn}, ${entry.school.countryNameEn}`}
                    </p>
                    {/* Every currency, one per line: showing only the first
                        would hide a school's riyal-priced intake behind its
                        sterling one. */}
                    {entry.prices.map((price) => (
                      <p
                        key={price.currency}
                        className="text-ink-muted mt-2 text-sm tabular-nums"
                      >
                        {copy.from}{" "}
                        {formatMoney(
                          price.lowestPriceMinor,
                          price.currency,
                          locale,
                        )}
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
