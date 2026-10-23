import Link from "next/link";

import { courseTypeLabel } from "@/components/discovery/catalog-labels";
import { Container } from "@/components/ui/container";
import { Icon } from "@/components/ui/icon";
import type { Locale } from "@/lib/locale";
import type { CourseType } from "@/server/domain/enums";

import { HOME_COPY } from "./home-copy";
import { SectionHeading } from "./section-heading";
import { localizedHref } from "@/lib/locale-path";

/**
 * Course types as entry points, set as an editorial list: the heading on one
 * side, one hairline-ruled row per type on the other. Not a grid of equal
 * cards (`bridge-design` section 6): the rows are read as a list, and the whole
 * row is the link.
 *
 * `courseTypes` is only the types some listable school teaches (from
 * `DestinationsService`), so every row lands on a non-empty result.
 */
export function CourseTypeList({
  locale,
  courseTypes,
}: {
  locale: Locale;
  courseTypes: CourseType[];
}) {
  const copy = HOME_COPY[locale];
  const to = (path: string) => localizedHref(path, locale);
  if (courseTypes.length === 0) return null;

  return (
    <section
      aria-labelledby="course-types-heading"
      className="bg-surface-sunken"
    >
      <Container className="grid gap-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            id="course-types-heading"
            title={copy.courseTypesTitle}
            lead={copy.courseTypesLead}
          />
        </div>

        <ul className="border-line min-w-0 border-t">
          {courseTypes.map((type) => (
            <li key={type} className="border-line border-b">
              <Link
                href={to(`/schools?courseType=${type}`)}
                className="group flex items-center justify-between gap-6 py-5"
              >
                <span className="min-w-0">
                  <span className="text-h3 text-ink group-hover:text-accent block font-semibold rtl:tracking-normal">
                    {courseTypeLabel(type, locale === "ar")}
                  </span>
                  <span className="text-ink-muted mt-1 block text-sm leading-relaxed">
                    {copy.courseTypeBlurb[type]}
                  </span>
                </span>
                <Icon
                  name="arrow-right"
                  className="text-ink-muted group-hover:text-accent"
                />
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
