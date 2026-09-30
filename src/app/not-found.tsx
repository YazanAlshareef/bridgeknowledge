import type { Metadata } from "next";

import { SITE_COPY } from "@/components/ui/site-copy";
import { NotFoundView } from "@/components/ui/not-found-view";
import { currentLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: SITE_COPY[await currentLocale()].notFoundTitle };
}

/** Any address with no page behind it. Answers 404, inside the site layout. */
export default async function NotFound() {
  return <NotFoundView locale={await currentLocale()} />;
}
