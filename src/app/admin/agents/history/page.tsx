import type { Metadata } from "next";
import Link from "next/link";

import { AdminNav } from "@/components/admin/agents/admin-nav";
import { AGENTS_COPY } from "@/components/admin/agents/agents-copy";
import { ExecutionList } from "@/components/admin/agents/execution-list";
import { makeFormat } from "@/components/admin/agents/format";
import { loadOrFail, requireAdminPage } from "@/components/admin/agents/guard";
import {
  HistoryFilters,
  type HistoryValues,
} from "@/components/admin/agents/history-filters";
import { buttonClassName } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pagination } from "@/components/ui/pagination";
import { currentLocale } from "@/lib/locale-server";
import { AiAgentExecutionService } from "@/server/services/ai-agent-execution.service";
import { AiAgentRegistryService } from "@/server/services/ai-agent-registry.service";

export const dynamic = "force-dynamic";

const executions = new AiAgentExecutionService();
const registry = new AiAgentRegistryService();

const FIELDS = ["agent", "status", "eventType", "from", "to", "q"] as const;

export async function generateMetadata(): Promise<Metadata> {
  return { title: AGENTS_COPY[await currentLocale()].history.title };
}

/** First value of a query parameter; an empty one means "not set". */
function one(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.trim() ? v.trim() : undefined;
}

/**
 * Searchable execution history. The filters are in the address, validated by
 * the service (a bad value is a "could not load", never silently ignored into a
 * different search).
 */
export default async function AgentHistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { actor, locale } = await requireAdminPage("/admin/agents/history");
  const copy = AGENTS_COPY[locale];
  const h = copy.history;
  const format = makeFormat(locale);

  const values: HistoryValues = {};
  for (const field of FIELDS) values[field] = one(params[field]);
  const page = Math.max(1, Number.parseInt(one(params.page) ?? "1", 10) || 1);
  const filtered = FIELDS.some((field) => values[field]);

  const loaded = await loadOrFail(async () => {
    const [result, agents] = await Promise.all([
      executions.list(actor, { ...values, page, pageSize: 20 }),
      registry.list(actor),
    ]);
    return { result, agents };
  });

  const pageUrl = (n: number) => {
    const query = new URLSearchParams();
    for (const field of FIELDS) {
      const v = values[field];
      if (v) query.set(field, v);
    }
    if (n > 1) query.set("page", String(n));
    const text = query.toString();
    return text ? `/admin/agents/history?${text}` : "/admin/agents/history";
  };

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <Container className="py-8 sm:py-12">
        <AdminNav current="agents" locale={locale} />
        <p className="mb-3 text-sm">
          <Link
            href="/admin/agents"
            className="text-accent underline underline-offset-4"
          >
            {h.back}
          </Link>
        </p>
        <h1 className="text-h1 font-semibold text-balance outline-none rtl:tracking-normal">
          {h.title}
        </h1>
        <p className="text-ink-muted mt-3 max-w-3xl text-base leading-relaxed">
          {h.lead}
        </p>

        {!loaded.ok ? (
          <ErrorState
            className="mt-8"
            locale={locale}
            title={copy.unavailable.title}
            description={copy.unavailable.body}
            action={
              <Link href={pageUrl(page)} className={buttonClassName("primary")}>
                {copy.unavailable.retry}
              </Link>
            }
          />
        ) : (
          <>
            <div className="mt-6">
              <HistoryFilters
                values={values}
                locale={locale}
                agents={loaded.value.agents.map((a) => ({
                  key: a.key,
                  name: locale === "ar" ? a.nameAr : a.nameEn,
                }))}
              />
            </div>

            <div className="mt-6">
              {loaded.value.result.items.length === 0 ? (
                filtered ? (
                  <EmptyState icon="search" title={h.none} />
                ) : (
                  <EmptyState
                    icon="clock"
                    title={h.noneYet}
                    description={h.noneYetHint}
                  />
                )
              ) : (
                <>
                  <p
                    className="text-ink-muted mb-3 text-sm"
                    role="status"
                    aria-live="polite"
                  >
                    {h.results(loaded.value.result.total)}
                    {" · "}
                    {h.page(
                      loaded.value.result.page,
                      Math.max(
                        1,
                        Math.ceil(
                          loaded.value.result.total /
                            loaded.value.result.pageSize,
                        ),
                      ),
                    )}
                  </p>
                  <ExecutionList
                    executions={loaded.value.result.items}
                    locale={locale}
                    format={format}
                  />
                  <Pagination
                    className="mt-6"
                    page={loaded.value.result.page}
                    totalPages={Math.ceil(
                      loaded.value.result.total / loaded.value.result.pageSize,
                    )}
                    href={pageUrl}
                    locale={locale}
                  />
                </>
              )}
            </div>
          </>
        )}
      </Container>
    </main>
  );
}
