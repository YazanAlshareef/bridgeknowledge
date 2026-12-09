import type { Metadata } from "next";

import { CatalogueStrip } from "@/components/home/CatalogueStrip";
import { ClosingCta } from "@/components/home/ClosingCta";
import { CourseTypeList } from "@/components/home/CourseTypeList";
import { DestinationExplorer } from "@/components/home/DestinationExplorer";
import { FinderSection } from "@/components/home/FinderSection";
import { Hero } from "@/components/home/Hero";
import { Reassurance } from "@/components/home/Reassurance";
import { HowItWorks } from "@/components/home/HowItWorks";
import { WhySection } from "@/components/home/WhySection";
import { HOME_COPY } from "@/components/home/home-copy";
import { currentLocale } from "@/lib/locale-server";
import { readDestinations } from "@/lib/read-destinations";
import { brandedTitle } from "@/lib/site-metadata";
import { anonymousActor } from "@/server/auth/context";
import { SchoolSearchService } from "@/server/services/school-search.service";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  const { metaTitle, lead } = HOME_COPY[locale];
  return {
    title: { absolute: brandedTitle(locale, metaTitle) },
    description: lead,
  };
}

/** Reads a live database on every request, so it must not be prerendered. */
export const dynamic = "force-dynamic";

const schoolSearch = new SchoolSearchService();

/** How many schools the destination explorer shows per country. */
const EXPLORER_SCHOOLS = 3;

type Props = { searchParams: Promise<{ destination?: string }> };

/**
 * The homepage.
 *
 * Its job is to say what Bridge Knowledge is and who it serves, and to start
 * discovery. Top to bottom: an ink hero that leads with the search question,
 * the guided finder, a strip of catalogue counts, the journey on an ink band,
 * the destination explorer, course types, why Bridge Knowledge and one
 * closing call to action. (The FAQ is on `/how-it-works`, D-0030.) Bands alternate paper and ink.
 *
 * A server component. The only client code on it is the guided finder (and the
 * existing scroll reveal), and everything works without either: the hero form
 * is a plain GET to `/schools`.
 *
 * Every figure and every option on it comes from the live catalogue. Nothing
 * on this page is invented: no counts, ratings, testimonials, logos or photos.
 */
export default async function HomePage({ searchParams }: Props) {
  const [locale, catalogue, params] = await Promise.all([
    currentLocale(),
    readDestinations(),
    searchParams,
  ]);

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
      <Hero locale={locale} catalogue={catalogue} />
      <FinderSection locale={locale} catalogue={catalogue} />
      <Reassurance locale={locale} id="reassurance-heading" />
      <CatalogueStrip locale={locale} catalogue={catalogue} />
      <HowItWorks locale={locale} />
      {selected && (
        <DestinationExplorer
          locale={locale}
          countries={catalogue.countries}
          selected={selected}
          schools={explorerSchools}
        />
      )}
      <CourseTypeList locale={locale} courseTypes={catalogue.courseTypes} />
      <WhySection locale={locale} />
      <ClosingCta locale={locale} />
    </main>
  );
}
