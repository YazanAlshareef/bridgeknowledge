import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  AccommodationList,
  CourseList,
  SaveSchoolButton,
  SchoolDetailHeader,
  StartApplicationPanel,
} from "@/components/discovery";
import { Container } from "@/components/ui/container";
import { currentActor } from "@/lib/current-actor";
import type { Locale } from "@/lib/locale";
import { currentLocale } from "@/lib/locale-server";
import { anonymousActor } from "@/server/auth/context";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";
import type { SchoolDetailResult } from "@/server/services/school-search.types";
import { AgentLinksService } from "@/server/services/agent-links.service";
import { GuardianshipService } from "@/server/services/guardianship.service";
import { ShortlistService } from "@/server/services/shortlist.service";

const COPY = {
  en: {
    allSchools: "All schools",
    breadcrumb: "Breadcrumb",
    courses: "Courses",
    accommodation: "Accommodation",
    photos: "Photos",
    notFound: "School not found",
    disclaimer:
      "Prices and course details are supplied by the school and may change. Bridge Knowledge is an independent platform: it does not verify accreditation claims, and it does not issue visas or government approvals.",
  },
  ar: {
    allSchools: "كل المعاهد",
    breadcrumb: "مسار التنقل",
    courses: "الدورات",
    accommodation: "السكن",
    photos: "الصور",
    notFound: "المعهد غير موجود",
    disclaimer:
      "الأسعار وتفاصيل الدورات يقدّمها المعهد نفسه وممكن تتغير. بريدج نولدج منصة مستقلة: ما تتحقق من الاعتمادات، وما تصدر تأشيرات ولا موافقات حكومية.",
  },
} satisfies Record<Locale, Record<string, string>>;

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearch = new SchoolSearchService();
const shortlistService = new ShortlistService();
const guardianships = new GuardianshipService();
const agentLinks = new AgentLinksService();

// Props are typed explicitly rather than via Next's generated `PageProps`, so
// `tsc --noEmit` does not require a prior build to succeed.
type Props = { params: Promise<{ slug: string }> };

/**
 * `notFound()` rather than a 500 for an unknown or unpublished slug.
 *
 * A draft school and a slug that never existed return the SAME 404 on purpose.
 * Distinguishing them would turn this page into an oracle that confirms an
 * unpublished school exists to anyone willing to guess its slug.
 */
async function loadSchool(slug: string): Promise<SchoolDetailResult> {
  try {
    return await schoolSearch.getBySlug(anonymousActor, slug);
  } catch (caught) {
    if (caught instanceof AppError && caught.code === "not_found") notFound();
    throw caught;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;

  try {
    const school = await schoolSearch.getBySlug(anonymousActor, slug);
    return {
      title: school.name,
      description:
        school.summary ??
        `${school.name} in ${school.city.nameEn}, ${school.country.nameEn}.`,
    };
  } catch {
    // The page itself renders the 404; metadata must not throw on the way.
    return { title: COPY[await currentLocale()].notFound };
  }
}

export default async function SchoolDetailPage({ params }: Props) {
  const { slug } = await params;
  const school = await loadSchool(slug);
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  const copy = COPY[locale];
  const signedIn = actor.kind === "user";

  // Only a signed-in visitor's own shortlist is ever read here — never
  // another user's, and never for an anonymous actor.
  // A parent may apply for a child they are linked to (D-0023), an agent
  // for a student who accepted it (D-0026). Active links only.
  const linkedStudents =
    actor.kind === "user" && actor.role === "parent"
      ? (await guardianships.listForActor(actor))
          .filter(
            (link) => link.viewerIs === "guardian" && link.status === "active",
          )
          .flatMap((link) =>
            // Active links always carry the id; the guard is for the type.
            link.otherParty.userId
              ? [
                  {
                    id: link.otherParty.userId,
                    name: link.otherParty.name ?? link.otherParty.email,
                  },
                ]
              : [],
          )
      : actor.kind === "user" && actor.role === "agent"
        ? (await agentLinks.listForActor(actor))
            .filter(
              (link) => link.viewerIs === "agent" && link.status === "active",
            )
            .flatMap((link) =>
              // Active links always carry the id; the guard is for the type.
              link.otherParty.userId
                ? [
                    {
                      id: link.otherParty.userId,
                      name: link.otherParty.name ?? link.otherParty.email,
                    },
                  ]
                : [],
            )
        : [];

  // Every row for this school (saved once for itself and once for a course is
  // two), so removing it removes them all.
  const savedItemIds = signedIn
    ? (await shortlistService.list(actor))
        .filter((entry) => entry.school.id === school.id)
        .map((entry) => entry.id)
    : [];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <nav
          aria-label={copy.breadcrumb}
          className="mb-6 flex items-center justify-between gap-4"
        >
          <Link
            href="/schools"
            className="text-ink-muted hover:text-ink text-sm"
          >
            <span aria-hidden="true" className="inline-block rtl:rotate-180">
              ←
            </span>{" "}
            {copy.allSchools}
          </Link>
          <SaveSchoolButton
            schoolId={school.id}
            schoolName={school.name}
            signedIn={signedIn}
            initiallySaved={savedItemIds.length > 0}
            shortlistItemIds={savedItemIds}
            returnTo={`/schools/${school.slug}`}
            locale={locale}
          />
        </nav>

        <SchoolDetailHeader school={school} locale={locale} />

        <div className="mt-10">
          <StartApplicationPanel
            schoolSlug={school.slug}
            courses={school.courses}
            accommodations={school.accommodations}
            linkedStudents={linkedStudents}
            viewer={
              actor.kind !== "user"
                ? "anonymous"
                : actor.role === "student" || actor.role === "parent"
                  ? "applicant"
                  : actor.role === "agent"
                    ? "agent"
                    : "other"
            }
            locale={locale}
          />
        </div>

        {/*
          No heading here: `CourseList` and `AccommodationList` render their
          own ("Available courses", with a count), and a page-level "Courses"
          stacked directly above it said the same thing twice. The section is
          labelled for assistive technology instead, so the landmark survives
          without the visual duplication.
        */}
        <section aria-label={copy.courses} className="mt-10">
          <CourseList courses={school.courses} locale={locale} />
        </section>

        <section aria-label={copy.accommodation} className="mt-10">
          <AccommodationList
            accommodations={school.accommodations}
            locale={locale}
          />
        </section>

        {school.images.length > 0 && (
          <section aria-labelledby="gallery-heading" className="mt-10">
            <h3
              id="gallery-heading"
              className="text-ink text-base font-semibold"
            >
              {copy.photos}
            </h3>
            <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {school.images.map((image) => (
                <li key={image.id}>
                  <figure className="border-border-subtle bg-surface-muted rounded-token-lg overflow-hidden border">
                    <div className="relative aspect-[4/3] w-full">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={image.url}
                        alt={image.alt}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    </div>
                    {image.caption && (
                      <figcaption className="text-ink-muted p-3 text-sm">
                        <bdi>{image.caption}</bdi>
                      </figcaption>
                    )}
                  </figure>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="border-border-subtle bg-surface-muted text-ink-muted rounded-token mt-12 border p-4 text-sm">
          {copy.disclaimer}
        </p>
      </Container>
    </main>
  );
}
