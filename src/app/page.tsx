import Link from "next/link";

import { ClosingCta } from "@/components/home/ClosingCta";
import { CourseTypeGrid } from "@/components/home/CourseTypeGrid";
import { DestinationExplorer } from "@/components/home/DestinationExplorer";
import { Faq } from "@/components/home/Faq";
import { HeroSearch } from "@/components/home/HeroSearch";
import { HOME_COPY } from "@/components/home/home-copy";
import { HowItWorks } from "@/components/home/HowItWorks";
import { StatsRow } from "@/components/home/StatsRow";
import { WhySection } from "@/components/home/WhySection";
import { Container } from "@/components/ui/container";
import { HeroVisual } from "@/components/visual/HeroVisual";
import { currentLocale } from "@/lib/locale-server";
import { anonymousActor } from "@/server/auth/context";
import { DestinationsService } from "@/server/services/destinations.service";
import { SchoolSearchService } from "@/server/services/school-search.service";

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const destinations = new DestinationsService();
const schoolSearch = new SchoolSearchService();

/** How many schools the destination explorer shows per country. */
const EXPLORER_SCHOOLS = 3;

type Props = { searchParams: Promise<{ destination?: string }> };

/**
 * The homepage.
 *
 * Structure follows the two reference sites the design was drawn from
 * (masiratna.com and lsi.edu, see docs/DECISIONS.md D-0019): search first,
 * then entry points by course and destination, what the platform does, how
 * the journey runs, honest answers, and one closing call to action.
 *
 * Every figure and every option on it comes from the live catalogue. Nothing
 * on this page is invented — no counts, ratings, testimonials or logos.
 */
export default async function HomePage({ searchParams }: Props) {
  const [locale, catalogue, params] = await Promise.all([
    currentLocale(),
    destinations.list(anonymousActor),
    searchParams,
  ]);
  const copy = HOME_COPY[locale];

  // The explorer opens on the requested country, else the one with the most
  // schools — the fullest first impression the catalogue can honestly give.
  const selected =
    catalogue.countries.find((c) => c.code === params.destination) ??
    [...catalogue.countries].sort((a, b) => b.schoolCount - a.schoolCount)[0];

  const explorerSchools = selected
    ? (
        await schoolSearch.search(anonymousActor, {
          country: selected.code,
          pageSize: EXPLORER_SCHOOLS,
        })
      ).data
    : [];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      {/*
        The homepage's job is to start a search, so the search is the first
        thing on it. The decorative panel is LAST in source order so a
        screen reader reaches the headline and the form before it.
      */}
      <Container className="py-12 sm:py-16">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <p className="text-primary text-sm font-semibold tracking-wide uppercase">
              {copy.eyebrow}
            </p>
            <h1 className="text-ink mt-3 text-4xl font-bold tracking-tight text-balance sm:text-5xl">
              {copy.title}
            </h1>
            <p className="text-ink-muted mt-5 text-lg leading-relaxed">
              {copy.lead}
            </p>

            <div className="mt-8">
              <HeroSearch locale={locale} catalogue={catalogue} />
            </div>

            <Link
              href="/schools"
              className="text-primary mt-4 inline-flex items-center gap-1 text-sm font-semibold hover:underline"
            >
              {copy.browseAll}
              <span aria-hidden="true" className="inline-block rtl:rotate-180">
                →
              </span>
            </Link>
          </div>

          <div className="min-w-0 lg:h-full lg:min-h-[26rem]">
            <HeroVisual />
          </div>
        </div>
      </Container>

      <Container className="pb-16 sm:pb-20">
        <StatsRow locale={locale} catalogue={catalogue} />
      </Container>

      <Container className="pb-16 sm:pb-20">
        <CourseTypeGrid locale={locale} courseTypes={catalogue.courseTypes} />
      </Container>

      {selected && (
        <div className="bg-surface-muted py-16 sm:py-20">
          <Container>
            <DestinationExplorer
              locale={locale}
              countries={catalogue.countries}
              selected={selected}
              schools={explorerSchools}
            />
          </Container>
        </div>
      )}

      <Container className="py-16 sm:py-20">
        <WhySection locale={locale} />
      </Container>

      <Container className="pb-16 sm:pb-20">
        <HowItWorks locale={locale} />
      </Container>

      <Container className="pb-16 sm:pb-20">
        <Faq locale={locale} />
      </Container>

      <Container className="pb-16 sm:pb-24">
        <ClosingCta locale={locale} />
      </Container>
    </main>
  );
}
