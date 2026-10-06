import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";

import { AccommodationList } from "@/components/discovery/AccommodationList";
import { ApplySelectionProvider } from "@/components/discovery/apply-selection";
import { CourseList } from "@/components/discovery/CourseList";
import { SchoolDetailHeader } from "@/components/discovery/SchoolDetailHeader";
import {
  AboutContent,
  OverviewContent,
  SchoolActionBar,
} from "@/components/discovery/SchoolPageSections";
import { SchoolGallery } from "@/components/discovery/SchoolGallery";
import { SCHOOL_COPY } from "@/components/discovery/school-copy";
import { localisedName } from "@/components/discovery/school-facts";
import { SchoolSection } from "@/components/discovery/school-section";
import {
  galleryImages,
  parseApplyChoice,
  safeAssetUrl,
  schoolSections,
} from "@/components/discovery/school-sections";
import { StartApplicationPanel } from "@/components/discovery/StartApplicationPanel";
import { CityCard } from "@/components/ui/city-card";
import { Container } from "@/components/ui/container";
import { Icon } from "@/components/ui/icon";
import { AnchorTabs } from "@/components/ui/tabs";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { anonymousActor } from "@/server/auth/context";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";
import type { SchoolDetailResult } from "@/server/services/school-search.types";
import { AgentLinksService } from "@/server/services/agent-links.service";
import { GuardianshipService } from "@/server/services/guardianship.service";
import { ShortlistService } from "@/server/services/shortlist.service";

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearch = new SchoolSearchService();
const shortlistService = new ShortlistService();
const guardianships = new GuardianshipService();
const agentLinks = new AgentLinksService();

// Props are typed explicitly rather than via Next's generated `PageProps`, so
// `tsc --noEmit` does not require a prior build to succeed.
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * One read per request, shared by the page and its metadata (React's `cache`),
 * so a school page costs one catalogue query, not two.
 */
const readSchool = cache((slug: string): Promise<SchoolDetailResult> =>
  schoolSearch.getBySlug(anonymousActor, slug),
);

/**
 * `notFound()` rather than a 500 for an unknown or unpublished slug.
 *
 * A draft school and a slug that never existed return the SAME 404 on purpose.
 * Distinguishing them would turn this page into an oracle that confirms an
 * unpublished school exists to anyone willing to guess its slug.
 */
async function loadSchool(slug: string): Promise<SchoolDetailResult> {
  try {
    return await readSchool(slug);
  } catch (caught) {
    if (caught instanceof AppError && caught.code === "not_found") notFound();
    throw caught;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const locale = await currentLocale();
  const copy = SCHOOL_COPY[locale];

  try {
    const school = await readSchool(slug);
    const city = localisedName(locale, school.city.nameEn, school.city.nameAr);
    const country = localisedName(
      locale,
      school.country.nameEn,
      school.country.nameAr,
    );
    const title = copy.metaTitle(school.name, city);
    // The school's own summary when it wrote one; otherwise what the
    // catalogue really holds. Nothing here is invented.
    const description =
      school.summary ??
      copy.metaDescription({
        name: school.name,
        city,
        country,
        courseCount: school.courses.length,
      });
    // A photograph address is only shared when it is http(s) or a path here.
    const photo = galleryImages(school).find((i) => safeAssetUrl(i.url));
    const path = `/schools/${school.slug}`;

    return {
      title,
      description,
      // Resolved against `metadataBase` (the root layout), so it is absolute.
      alternates: { canonical: path },
      openGraph: {
        type: "website",
        title,
        description,
        url: path,
        siteName: "Bridge Knowledge",
        locale: locale === "ar" ? "ar_SA" : "en_GB",
        ...(photo
          ? { images: [{ url: safeAssetUrl(photo.url)!, alt: photo.alt }] }
          : {}),
      },
    };
  } catch {
    // The page itself renders the 404; metadata must not throw on the way.
    return { title: copy.notFound };
  }
}

export default async function SchoolDetailPage({
  params,
  searchParams,
}: Props) {
  const { slug } = await params;
  const school = await loadSchool(slug);
  // The choice carried back from signing in, checked against this school.
  const choice = parseApplyChoice(await searchParams, school);
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  const copy = SCHOOL_COPY[locale];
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

  const sections = schoolSections(school);
  const images = galleryImages(school);
  const hasCourses = school.courses.length > 0;
  const viewer =
    actor.kind !== "user"
      ? "anonymous"
      : actor.role === "student" || actor.role === "parent"
        ? "applicant"
        : actor.role === "agent"
          ? "agent"
          : "other";
  // Whether there is anything to apply WITH from here: not a school account,
  // and not an agent with nobody to apply for. Only then are Select buttons
  // and the phone bar's action offered.
  const canApply =
    hasCourses &&
    (viewer === "anonymous" ||
      viewer === "applicant" ||
      (viewer === "agent" && linkedStudents.length > 0));
  const cityName = localisedName(
    locale,
    school.city.nameEn,
    school.city.nameAr,
  );
  const countryName = localisedName(
    locale,
    school.country.nameEn,
    school.country.nameAr,
  );

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <SchoolDetailHeader
        school={school}
        locale={locale}
        save={{
          signedIn,
          saved: savedItemIds.length > 0,
          itemIds: savedItemIds,
          returnTo: `/schools/${school.slug}`,
        }}
      />

      <AnchorTabs
        label={copy.nav.label}
        items={sections.map((id) => ({ id, label: copy.nav[id] }))}
        offset="top-16"
        contained
      />

      <ApplySelectionProvider initial={choice}>
        <Container className="grid gap-10 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
          <div className="min-w-0 space-y-12 sm:space-y-14">
            {images.length > 0 ? (
              <section id="photos" aria-labelledby="photos-heading">
                <h2 id="photos-heading" className="sr-only">
                  {copy.gallery.heading}
                </h2>
                <SchoolGallery images={images} locale={locale} />
              </section>
            ) : (
              // No photograph yet: a labelled drawing of the city, never a
              // grey placeholder box (D-0030).
              <CityCard
                variant="banner"
                cityName={cityName ?? school.name}
                countryName={countryName ?? ""}
                locale={locale}
                seed={school.city.slug}
              />
            )}

            <SchoolSection id="overview" title={copy.overview.heading}>
              <OverviewContent school={school} locale={locale} />
            </SchoolSection>

            {sections.includes("courses") && (
              <SchoolSection
                id="courses"
                title={copy.courses.heading}
                meta={copy.courses.count(school.courses.length)}
              >
                <CourseList
                  courses={school.courses}
                  locale={locale}
                  selectable={canApply}
                />
              </SchoolSection>
            )}

            {sections.includes("accommodation") && (
              <SchoolSection
                id="accommodation"
                title={copy.accommodation.heading}
                meta={copy.accommodation.count(school.accommodations.length)}
              >
                <p className="bg-surface-sunken text-ink rounded-control flex items-start gap-2 p-3 text-sm">
                  <Icon
                    name="info"
                    size={18}
                    className="text-ink-muted mt-0.5 shrink-0"
                  />
                  <span>{copy.accommodation.note}</span>
                </p>
                <AccommodationList
                  accommodations={school.accommodations}
                  locale={locale}
                  selectable={canApply}
                />
              </SchoolSection>
            )}

            {sections.includes("about") && (
              <SchoolSection id="about" title={copy.about.heading}>
                <AboutContent school={school} locale={locale} />
              </SchoolSection>
            )}
          </div>

          {/* Sticky from `lg`, and scrollable inside: on a short screen the
              panel is taller than the room under the header and tabs, and a
              pinned panel taller than the screen hides its own button. */}
          <div className="lg:sticky lg:top-32 lg:-m-1 lg:max-h-[calc(100dvh-9rem)] lg:self-start lg:overflow-y-auto lg:p-1">
            <StartApplicationPanel
              schoolSlug={school.slug}
              courses={school.courses}
              accommodations={school.accommodations}
              linkedStudents={linkedStudents}
              viewer={viewer}
              locale={locale}
            />
          </div>
        </Container>
      </ApplySelectionProvider>

      <Container className="pb-12">
        <p className="bg-surface-sunken text-ink-muted rounded-card p-4 text-sm">
          {copy.disclaimer}
        </p>
      </Container>

      {canApply && <SchoolActionBar prices={school.prices} locale={locale} />}
    </main>
  );
}
