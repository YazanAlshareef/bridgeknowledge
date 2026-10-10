import type { Metadata } from "next";

import { LegalView } from "@/components/legal/LegalView";
import { LEGAL_COPY } from "@/components/legal/legal-copy";
import { currentLocale } from "@/lib/locale-server";

/** Static words in either language; rendered per request like the other pages. */
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const doc = LEGAL_COPY[await currentLocale()].documents.privacy;
  return { title: doc.metaTitle, description: doc.metaDescription };
}

export default async function Page() {
  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <LegalView slug="privacy" locale={await currentLocale()} />
    </main>
  );
}
