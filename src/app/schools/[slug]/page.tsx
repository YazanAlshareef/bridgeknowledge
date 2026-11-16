import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";

import { AccommodationList } from "@/components/discovery/AccommodationList";
import { ChooseCourse } from "@/components/discovery/ChooseCourse";
import { CourseList } from "@/components/discovery/CourseList";
import { SchoolDetailHeader } from "@/components/discovery/SchoolDetailHeader";
import {
  AboutContent,
  OverviewContent,
  SchoolActionBar,
} from "@/components/discovery/SchoolPageSections";
import { SchoolGallery } from "@/components/discovery/SchoolGallery";
import { courseHref } from "@/components/discovery/course-page";
import { SCHOOL_COPY } from "@/components/discovery/school-copy";
import { localisedName } from "@/components/discovery/school-facts";
import { SchoolSection } from "@/components/discovery/school-section";
import {
  galleryImages,
  safeAssetUrl,
  schoolSections,
} from "@/components/discovery/school-sections";
import {
  AccreditationContent,
  CityContent,
  FaqContent,
  LinksContent,
  RequirementsContent,
} from "@/components/discovery/SchoolExtraSections";
import { SCHOOL_EXTRA_COPY } from "@/components/discovery/school-extra-copy";
import { SchoolCard } from "@/components/discovery/SchoolCard";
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
import { ShortlistService } from "@/server/services/shortlist.service";

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearch = new SchoolSearchService();
const shortlistService = new ShortlistService();

// Props are typed explicitly rather than via Next's generated `PageProps`, so
// `tsc --noEmit` does not require a prior build to succeed.
type Props = {
  params: Promise<{ slug: string }>;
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

export default async function SchoolDetailPage({ params }: Props) {
  const { slug } = await params;
  const school = await loadSchool(slug);
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  const copy = SCHOOL_COPY[locale];
  const extra = SCHOOL_EXTRA_COPY[locale];
  const signedIn = actor.kind === "user";

  // Only a signed-in visitor's own shortlist is ever read here — never
  // another user's, and never for an anonymous actor.
  // Every row for this school (saved once for itself and once for a course is
  // two), so removing it removes them all.
  const savedItemIds = signedIn
    ? (await shortlistService.list(actor))
        .filter((entry) => entry.school.id === school.id)
        .map((entry) => entry.id)
    : [];

  // Other schools in the same country (the city when it has more than one),
  // so a student can compare without going back to the search.
  const related = (
    await schoolSearch.search(anonymousActor, {
      country: school.country.code,
      pageSize: 4,
    })
  ).data
    .filter((other) => other.id !== school.id)
    .slice(0, 3);

  const sections = schoolSections(school);
  const images = galleryImages(school);
  const hasCourses = school.courses.length > 0;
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
        items={[
          // The order of the sections on the page.
          ...sections
            .filter((id) => id !== "about")
            .map((id) => ({ id, label: copy.nav[id] })),
          { id: "requirements", label: extra.nav.requirements },
          { id: "accreditation", label: extra.nav.accreditation },
          { id: "city", label: extra.nav.city },
          ...(sections.includes("about")
            ? [{ id: "about", label: copy.nav.about }]
            : []),
          { id: "faq", label: extra.nav.faq },
        ]}
        offset="top-16"
        contained
      />

      <Container className="grid gap-10 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <div className="min-w-0 space-y-12 sm:space-y-14">
          {images.length > 0 ? (
            <section
              id="photos"
              aria-labelledby="photos-heading"
              data-vt-target="media"
            >
              <h2 id="photos-heading" className="sr-only">
                {copy.gallery.heading}
              </h2>
              <SchoolGallery images={images} locale={locale} />
            </section>
          ) : (
            // No photograph yet: a labelled drawing of the city, never a
            // grey placeholder box (D-0030).
            // `data-vt-target`: where the results card's picture lands when
            // the visitor came from it (SchoolTransitionTarget).
            <div data-vt-target="media" className="rounded-card">
              <CityCard
                variant="banner"
                cityName={cityName ?? school.name}
                countryName={countryName ?? ""}
                locale={locale}
                seed={school.city.slug}
              />
            </div>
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
                courseHref={(course) => courseHref(school.slug, course.slug)}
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
              />
            </SchoolSection>
          )}

          <SchoolSection id="requirements" title={extra.requirements.heading}>
            <RequirementsContent
              courses={school.courses}
              locale={locale}
              websiteUrl={school.websiteUrl}
            />
          </SchoolSection>

          <SchoolSection id="accreditation" title={extra.accreditation.heading}>
            <AccreditationContent
              accreditations={school.accreditations}
              records={school.accreditationRecords}
              locale={locale}
            />
          </SchoolSection>

          <SchoolSection id="city" title={extra.city.heading}>
            {images.length > 0 && (
              <div className="rounded-card mb-4">
                <CityCard
                  variant="banner"
                  cityName={cityName ?? school.name}
                  countryName={countryName ?? ""}
                  locale={locale}
                  seed={school.city.slug}
                />
              </div>
            )}
            <CityContent
              cityName={cityName ?? school.name}
              countryName={countryName ?? ""}
              countryCode={school.country.code}
              citySlug={school.city.slug}
              locale={locale}
            />
          </SchoolSection>

          {sections.includes("about") && (
            <SchoolSection id="about" title={copy.about.heading}>
              <AboutContent school={school} locale={locale} />
              <div className="mt-6">
                <LinksContent websiteUrl={school.websiteUrl} locale={locale} />
              </div>
            </SchoolSection>
          )}

          <SchoolSection id="faq" title={extra.faq.heading}>
            <FaqContent locale={locale} />
          </SchoolSection>
        </div>

        {/* Sticky from `lg`, and scrollable inside: a long course list is
              taller than the room under the header and tabs. Below `lg` the
              Courses section is the list, so the column is not drawn. */}
        {hasCourses && (
          <div className="hidden lg:sticky lg:top-32 lg:-m-1 lg:block lg:max-h-[calc(100dvh-9rem)] lg:self-start lg:overflow-y-auto lg:p-1">
            <ChooseCourse
              schoolSlug={school.slug}
              courses={school.courses}
              locale={locale}
            />
          </div>
        )}
      </Container>

      {related.length > 0 && (
        <Container className="pb-12">
          <section aria-labelledby="related-heading">
            <h2
              id="related-heading"
              className="text-h2 text-ink font-semibold rtl:tracking-normal"
            >
              {extra.related.heading}
            </h2>
            <p className="text-ink-muted mt-2 max-w-prose text-sm">
              {extra.related.lead(countryName ?? "")}
            </p>
            <ul className="mt-6 grid gap-4">
              {related.map((other) => (
                <li key={other.id}>
                  <SchoolCard school={other} locale={locale} />
                </li>
              ))}
            </ul>
          </section>
        </Container>
      )}

      <Container className="pb-12">
        <p className="bg-surface-sunken text-ink-muted rounded-card p-4 text-sm">
          {copy.disclaimer}
        </p>
      </Container>

      {hasCourses && <SchoolActionBar prices={school.prices} locale={locale} />}
    </main>
  );
}
