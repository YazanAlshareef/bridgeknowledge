import type { Metadata } from "next";

import { CreditsView } from "@/components/photo-credits/CreditsView";
import { CREDITS_COPY } from "@/components/photo-credits/credits-copy";
import { currentLocale } from "@/lib/locale-server";

/** Static words in either language; rendered per request like the other pages. */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const copy = CREDITS_COPY[await currentLocale()];
  return { title: copy.metaTitle, description: copy.metaDescription };
}

export default async function Page() {
  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <CreditsView locale={await currentLocale()} />
    </main>
  );
}
