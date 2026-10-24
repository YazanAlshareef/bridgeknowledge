import type { Metadata } from "next";

import { Container } from "@/components/ui/container";
import { VISA_COPY } from "@/components/visa/visa-copy";
import { VisaForm } from "@/components/visa/VisaForm";
import { pageMetadata } from "@/components/seo/page-metadata";
import { currentLocale } from "@/lib/locale-server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  return pageMetadata({
    locale,
    path: "/visa",
    title: VISA_COPY[locale].metaTitle,
    description: VISA_COPY[locale].metaDescription,
  });
}

/** Visa guidance (D-0049): sourced general information, or an honest "we have none". */
export default async function VisaPage() {
  const locale = await currentLocale();
  const copy = VISA_COPY[locale];
  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="max-w-3xl py-8 sm:py-12">
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 text-base leading-relaxed">
          {copy.lead}
        </p>
        <VisaForm locale={locale} />
      </Container>
    </main>
  );
}
