import type { Metadata } from "next";

import { HowItWorksView } from "@/components/how-it-works/HowItWorksView";
import { HOW_IT_WORKS_COPY } from "@/components/how-it-works/how-it-works-copy";
import { pageMetadata } from "@/components/seo/page-metadata";
import { currentLocale } from "@/lib/locale-server";

/**
 * How Bridge Knowledge works: public, static copy in either language. It
 * reads the locale cookie, so it is rendered per request rather than
 * prerendered, like every other page that follows the language toggle.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  const copy = HOW_IT_WORKS_COPY[locale];
  return pageMetadata({
    locale,
    path: "/how-it-works",
    title: copy.metaTitle,
    description: copy.metaDescription,
  });
}

export default async function HowItWorksPage() {
  const locale = await currentLocale();

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <HowItWorksView locale={locale} />
    </main>
  );
}
