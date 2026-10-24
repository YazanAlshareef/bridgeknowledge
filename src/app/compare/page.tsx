import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ComparisonTable } from "@/components/discovery/ComparisonTable";
import { COMPARE_COPY } from "@/components/discovery/compare-copy";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { buttonClassName } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { SITE_COPY } from "@/components/ui/site-copy";
import { TextLink } from "@/components/ui/text-link";
import { pageMetadata } from "@/components/seo/page-metadata";
import { currentActor } from "@/lib/current-actor";
import { currentLocale } from "@/lib/locale-server";
import { localizedHref } from "@/lib/locale-path";
import { ShortlistService } from "@/server/services/shortlist.service";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  return pageMetadata({
    locale,
    path: "/compare",
    title: COMPARE_COPY[locale].title,
    description: COMPARE_COPY[locale].metaDescription,
    robots: NO_INDEX,
  });
}
export const dynamic = "force-dynamic";

const shortlistService = new ShortlistService();

/** The page heading's id: focus returns to it after a school is removed. */
const HEADING_ID = "compare-title";

/**
 * The signed-in user's saved schools, side by side.
 *
 * Data comes from `ShortlistService.compare`, which the app can also reach at
 * `GET /api/v1/shortlist/compare`. The page only renders it. Translated, so
 * unlike most signed-in pages its <main> follows the chosen locale.
 *
 * Nothing here ranks or totals prices: each school's own lines are shown in
 * its own currency and unit (see `ComparisonTable`).
 */
export default async function ComparePage() {
  const actor = await currentActor();
  const locale = await currentLocale();
  if (actor.kind !== "user") {
    redirect(
      localizedHref(`/login?next=${localizedHref("/compare", locale)}`, locale),
    );
  }

  const schools = await shortlistService.compare(actor);
  const copy = COMPARE_COPY[locale];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <Breadcrumbs
          locale={locale}
          items={[
            { label: SITE_COPY[locale].dashboard, href: "/dashboard" },
            { label: copy.title },
          ]}
        />
        <h1
          id={HEADING_ID}
          tabIndex={-1}
          className="text-h1 mt-3 font-semibold text-balance outline-none rtl:tracking-normal"
        >
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-2xl text-base leading-relaxed">
          {copy.lead}
        </p>

        {schools.length === 0 && (
          <EmptyState
            className="mt-8"
            icon="heart"
            title={copy.emptyTitle}
            description={copy.empty}
            action={
              <Link
                href={localizedHref("/schools", locale)}
                className={buttonClassName("primary")}
              >
                {copy.browse}
              </Link>
            }
          />
        )}

        {schools.length === 1 && (
          <p
            role="status"
            className="border-line bg-surface-sunken rounded-card mt-8 border p-4 text-sm"
          >
            {copy.one}{" "}
            <TextLink
              href={localizedHref("/schools", locale)}
              className="font-medium"
            >
              {copy.browse}
            </TextLink>
          </p>
        )}

        {schools.length > 0 && (
          <div className="mt-8">
            <ComparisonTable
              schools={schools}
              locale={locale}
              removeFocusId={HEADING_ID}
            />
          </div>
        )}
      </Container>
    </main>
  );
}
