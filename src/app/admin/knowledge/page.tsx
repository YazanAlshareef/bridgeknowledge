import type { Metadata } from "next";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import { ADMIN_SUPPORT_COPY } from "@/components/admin/support/admin-support-copy";
import { KnowledgeForm } from "@/components/admin/support/KnowledgeForm";
import { KnowledgeRow } from "@/components/admin/support/KnowledgeRow";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { currentLocale } from "@/lib/locale-server";
import { KnowledgeService } from "@/server/services/knowledge.service";

export const dynamic = "force-dynamic";

const knowledge = new KnowledgeService();

export async function generateMetadata(): Promise<Metadata> {
  return { title: ADMIN_SUPPORT_COPY[await currentLocale()].knowledge.title };
}

/** Staff write, verify and retire the articles the support agent may quote (D-0038). */
export default async function KnowledgeAdminPage() {
  const { actor, locale } = await requireAdminPage("/admin/knowledge");
  const copy = ADMIN_SUPPORT_COPY[locale].knowledge;
  const date = new Intl.DateTimeFormat(
    locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB",
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    },
  );
  const loaded = await loadOrFail(() => knowledge.list(actor));

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <AdminNav current="knowledge" locale={locale} />
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {copy.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {copy.lead}
        </p>

        <details className="border-line bg-surface rounded-card mt-8 border p-4">
          <summary className="min-h-11 cursor-pointer font-medium">
            {copy.new}
          </summary>
          <div className="mt-4">
            <KnowledgeForm locale={locale} />
          </div>
        </details>

        {!loaded.ok ? (
          <ErrorState className="mt-8" locale={locale} />
        ) : loaded.value.length === 0 ? (
          <EmptyState className="mt-8" icon="book-open" title={copy.none} />
        ) : (
          <ul className="border-line bg-surface rounded-card divide-line mt-8 divide-y border">
            {loaded.value.map((a) => (
              <KnowledgeRow
                key={a.id}
                locale={locale}
                status={a.status}
                origin={a.origin}
                version={a.version}
                verifiedAt={a.verifiedAt ? date.format(a.verifiedAt) : null}
                article={{
                  id: a.id,
                  key: a.key,
                  kind: a.kind,
                  audience: a.audience,
                  titleEn: a.titleEn,
                  titleAr: a.titleAr,
                  bodyEn: a.bodyEn,
                  bodyAr: a.bodyAr,
                  sourceUrl: a.sourceUrl,
                  sourceNote: a.sourceNote,
                  ownerName: a.ownerName,
                }}
              />
            ))}
          </ul>
        )}
      </Container>
    </main>
  );
}
