import Link from "next/link";

import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import { Reveal } from "@/components/visual/Reveal";
import type { Locale } from "@/lib/locale";
import type { CourseType } from "@/server/domain/enums";

import { HOME_COPY } from "./home-copy";
import { SectionHeading } from "./section-heading";

/**
 * Course types as entry points — LSI's age-group cards, rebuilt on the
 * course types this catalogue actually has.
 *
 * `courseTypes` is only the types some listable school teaches (from
 * `DestinationsService`), so every card lands on a non-empty result.
 */
export function CourseTypeGrid({
  locale,
  courseTypes,
}: {
  locale: Locale;
  courseTypes: CourseType[];
}) {
  const copy = HOME_COPY[locale];
  if (courseTypes.length === 0) return null;

  return (
    <section aria-labelledby="course-types-heading">
      <SectionHeading
        id="course-types-heading"
        title={copy.courseTypesTitle}
        lead={copy.courseTypesLead}
      />

      <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {courseTypes.map((type, index) => (
          <li key={type}>
            <Reveal delay={Math.min(index, 5) * 0.05} className="h-full">
              <Link
                href={`/schools?courseType=${type}`}
                className="group border-border-subtle bg-surface-raised hover:border-primary rounded-token-lg flex h-full flex-col border p-5 transition-colors"
              >
                <span className="text-ink group-hover:text-primary font-semibold">
                  {courseTypeLabel(type, locale === "ar")}
                </span>
                <span className="text-ink-muted mt-1.5 flex-1 text-sm leading-relaxed">
                  {copy.courseTypeBlurb[type]}
                </span>
                {/* Directional: points "forward", so it mirrors in RTL. */}
                <span
                  aria-hidden="true"
                  className="text-primary mt-3 inline-block text-sm rtl:rotate-180"
                >
                  →
                </span>
              </Link>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}
