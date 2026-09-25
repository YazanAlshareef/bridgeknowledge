import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  AccommodationList,
  CourseList,
  SchoolDetailHeader,
} from "@/components/discovery";
import { Container } from "@/components/ui/container";
import { anonymousActor } from "@/server/auth/context";
import { AppError } from "@/server/errors";
import { SchoolSearchService } from "@/server/services/school-search.service";
import type { SchoolDetailResult } from "@/server/services/school-search.types";

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearch = new SchoolSearchService();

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
    return { title: "School not found" };
  }
}

export default async function SchoolDetailPage({ params }: Props) {
  const { slug } = await params;
  const school = await loadSchool(slug);

  return (
    <main className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-6">
          <Link
            href="/schools"
            className="text-ink-muted hover:text-ink text-sm"
          >
            <span aria-hidden="true" className="inline-block rtl:rotate-180">
              ←
            </span>{" "}
            All schools
          </Link>
        </nav>

        <SchoolDetailHeader school={school} />

        {/*
          No heading here: `CourseList` and `AccommodationList` render their
          own ("Available courses", with a count), and a page-level "Courses"
          stacked directly above it said the same thing twice. The section is
          labelled for assistive technology instead, so the landmark survives
          without the visual duplication.
        */}
        <section aria-label="Courses" className="mt-10">
          <CourseList courses={school.courses} />
        </section>

        <section aria-label="Accommodation" className="mt-10">
          <AccommodationList accommodations={school.accommodations} />
        </section>

        {school.images.length > 0 && (
          <section aria-labelledby="gallery-heading" className="mt-10">
            <h3
              id="gallery-heading"
              className="text-ink text-base font-semibold"
            >
              Photos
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
                        {image.caption}
                      </figcaption>
                    )}
                  </figure>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="border-border-subtle bg-surface-muted text-ink-muted rounded-token mt-12 border p-4 text-sm">
          Prices and course details are supplied by the school and may change.
          Bridge Knowledge is an independent platform: it does not verify
          accreditation claims, and it does not issue visas or government
          approvals.
        </p>
      </Container>
    </main>
  );
}
