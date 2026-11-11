import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";

import { ApplicantOnlyNotice } from "@/components/discovery/ApplicantOnly";
import { CourseGlance } from "@/components/discovery/CourseGlance";
import { CourseApply } from "@/components/discovery/CourseApply";
import { CourseDetailHeader } from "@/components/discovery/CourseDetailHeader";
import { CourseList } from "@/components/discovery/CourseList";
import { COURSE_COPY } from "@/components/discovery/course-copy";
import {
  courseHref,
  parseCourseApplyChoice,
} from "@/components/discovery/course-page";
import { SCHOOL_COPY } from "@/components/discovery/school-copy";
import { localisedName } from "@/components/discovery/school-facts";
import { SchoolSection } from "@/components/discovery/school-section";
import { safeAssetUrl } from "@/components/discovery/school-sections";
import { Container } from "@/components/ui/container";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import { currentActor } from "@/lib/current-actor";
import { applyViewer, linkedStudentsFor } from "@/lib/linked-students";
import { currentLocale } from "@/lib/locale-server";
import { anonymousActor } from "@/server/auth/context";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";
import type { CourseDetailResult } from "@/server/services/school-search.types";
import { ShortlistService } from "@/server/services/shortlist.service";

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearch = new SchoolSearchService();
const shortlistService = new ShortlistService();

// Props are typed explicitly rather than via Next's generated `PageProps`, so
// `tsc --noEmit` does not require a prior build to succeed.
type Props = {
  params: Promise<{ slug: string; courseSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** One read per request, shared by the page and its metadata. */
const readCourse = cache(
  (slug: string, courseSlug: string): Promise<CourseDetailResult> =>
    schoolSearch.getCourse(anonymousActor, slug, courseSlug),
);

/**
 * `notFound()` rather than a 500 for a course that is not there. An unknown
 * school, an unknown or unpublished course, and a course slug that belongs to a
 * DIFFERENT school all answer the same 404: the service looks the course up
 * among THIS school's published courses, so this page cannot be used to confirm
 * that an unpublished course exists.
 */
async function loadCourse(
  slug: string,
  courseSlug: string,
): Promise<CourseDetailResult> {
  try {
    return await readCourse(slug, courseSlug);
  } catch (caught) {
    if (caught instanceof AppError && caught.code === "not_found") notFound();
    throw caught;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, courseSlug } = await params;
  const locale = await currentLocale();
  const copy = COURSE_COPY[locale];

  try {
    const { course, school } = await readCourse(slug, courseSlug);
    const city = localisedName(locale, school.city.nameEn, school.city.nameAr);
    const title = copy.metaTitle(course.name, school.name);
    // The course's own description when it has one; otherwise what the
    // catalogue really holds. Nothing here is invented.
    const description =
      course.description ??
      copy.metaDescription({
        course: course.name,
        school: school.name,
        city,
      });
    const photo = safeAssetUrl(school.coverImageUrl);
    const path = courseHref(school.slug, course.slug);

    return {
      title,
      description,
      alternates: { canonical: path },
      openGraph: {
        type: "website",
        title,
        description,
        url: path,
        siteName: "Bridge Knowledge",
        locale: locale === "ar" ? "ar_SA" : "en_GB",
        ...(photo
          ? { images: [{ url: photo, alt: school.coverImageAlt ?? "" }] }
          : {}),
      },
    };
  } catch {
    // The page itself renders the 404; metadata must not throw on the way.
    return { title: copy.notFound };
  }
}

export default async function CourseDetailPage({
  params,
  searchParams,
}: Props) {
  const { slug, courseSlug } = await params;
  const { course, school, accommodations, otherCourses } = await loadCourse(
    slug,
    courseSlug,
  );
  // The choice carried back from signing in, checked against this course.
  const choice = parseCourseApplyChoice(await searchParams, {
    course,
    accommodations,
  });
  const [actor, locale] = await Promise.all([currentActor(), currentLocale()]);
  const copy = COURSE_COPY[locale];
  const schoolCopy = SCHOOL_COPY[locale];
  const signedIn = actor.kind === "user";

  const linkedStudents = await linkedStudentsFor(actor);
  // Every row for this school (saved once for itself and once for a course is
  // two), so removing it removes them all. Only a signed-in visitor's own
  // shortlist is ever read.
  const savedItemIds = signedIn
    ? (await shortlistService.list(actor))
        .filter((entry) => entry.school.id === school.id)
        .map((entry) => entry.id)
    : [];
  const path = courseHref(school.slug, course.slug);

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <CourseDetailHeader
        course={course}
        school={school}
        locale={locale}
        save={{
          signedIn,
          saved: savedItemIds.length > 0,
          itemIds: savedItemIds,
          returnTo: path,
        }}
      />

      <Container className="grid gap-10 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <div className="min-w-0 space-y-12 sm:space-y-14">
          {/* A phone has no apply card: the applicant-only box sits up here. */}
          <ApplicantOnlyNotice
            note={course.priceNote}
            locale={locale}
            className="lg:hidden"
          />

          <SchoolSection id="about" title={copy.about.heading}>
            {course.description ? (
              <p className="text-ink max-w-prose leading-relaxed whitespace-pre-line">
                <bdi>{course.description}</bdi>
              </p>
            ) : (
              <CourseGlance
                course={course}
                schoolSummary={school.summary}
                schoolSummaryAr={school.summaryAr}
                locale={locale}
              />
            )}
          </SchoolSection>

          {accommodations.length > 0 && (
            <SchoolSection
              id="accommodation"
              title={copy.accommodation.heading}
              meta={schoolCopy.accommodation.count(accommodations.length)}
            >
              <p className="bg-surface-sunken text-ink rounded-control flex items-start gap-2 p-3 text-sm">
                <Icon
                  name="info"
                  size={18}
                  className="text-ink-muted mt-0.5 shrink-0"
                />
                <span>{schoolCopy.accommodation.note}</span>
              </p>
              <p className="mt-4">
                <TextLink
                  href={`/schools/${school.slug}#accommodation`}
                  locale={locale}
                  className="inline-flex min-h-6 items-center pointer-coarse:min-h-11"
                >
                  {copy.accommodation.see}
                </TextLink>
              </p>
            </SchoolSection>
          )}
        </div>

        <CourseApply
          course={course}
          schoolSlug={school.slug}
          accommodations={accommodations}
          viewer={applyViewer(actor)}
          linkedStudents={linkedStudents}
          locale={locale}
          initial={choice}
        />
      </Container>

      {/* After the grid, not inside it: in the document the apply card comes
          right after the course's own content, so a keyboard visitor reaches
          the weeks field before seven other courses' links. */}
      {otherCourses.length > 0 && (
        <Container className="pb-10 sm:pb-12">
          <SchoolSection
            id="courses"
            title={copy.others.heading}
            meta={copy.others.count(otherCourses.length)}
          >
            <CourseList
              courses={otherCourses}
              locale={locale}
              courseHref={(other) => courseHref(school.slug, other.slug)}
            />
          </SchoolSection>
        </Container>
      )}

      <Container className="pb-12">
        <p className="bg-surface-sunken text-ink-muted rounded-card p-4 text-sm">
          {schoolCopy.disclaimer}
        </p>
      </Container>
    </main>
  );
}
