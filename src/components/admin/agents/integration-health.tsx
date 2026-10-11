import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Heading } from "@/components/ui/heading";
import type { Locale } from "@/lib/locale";
import type { AiIntegrationHealth } from "@/server/domain/ai-agents";
import type { IntegrationStatus } from "@/server/services/ai-integration.service";

import { AGENTS_COPY } from "./agents-copy";
import { CheckIntegration } from "./check-integration";
import type { Format } from "./format";
import { Time } from "./time";

const TONE: Record<AiIntegrationHealth, BadgeTone> = {
  not_built: "neutral",
  not_configured: "neutral",
  configured_untested: "warning",
  verified: "success",
  stale: "warning",
  failing: "danger",
};

/**
 * What can honestly be said about each system an agent depends on. A planned
 * integration says it is not built; a configured one says it has not been tested
 * until a check has really run.
 */
export function IntegrationHealth({
  integrations,
  locale,
  format,
}: {
  integrations: IntegrationStatus[];
  locale: Locale;
  format: Format;
}) {
  const copy = AGENTS_COPY[locale].integrations;
  return (
    <section aria-labelledby="integrations-title" className="mt-10">
      <Heading level={2} size="h2" id="integrations-title">
        {copy.heading}
      </Heading>
      <p className="text-ink-muted mt-2 max-w-3xl text-sm">{copy.lead}</p>
      <ul className="border-line bg-surface rounded-card divide-line mt-4 divide-y border">
        {integrations.map((item) => {
          const name = locale === "ar" ? item.nameAr : item.nameEn;
          const note = locale === "ar" ? item.noteAr : item.noteEn;
          return (
            <li
              key={item.key}
              data-integration={item.key}
              className="grid gap-x-6 gap-y-2 p-4 text-sm md:grid-cols-[1fr_auto]"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    <bdi>{name}</bdi>
                  </span>
                  <Badge tone={TONE[item.health]}>
                    {copy.health[item.health]}
                  </Badge>
                </div>
                <p className="text-ink-muted mt-1">{note}</p>
                {item.built && (
                  <dl className="text-ink-muted mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <div>
                      <dt className="inline">{copy.configured}: </dt>
                      <dd className="inline">
                        {item.configured
                          ? AGENTS_COPY[locale].words.yes
                          : copy.notConfigured}
                      </dd>
                    </div>
                    {item.requires.length > 0 && (
                      <div>
                        <dt className="inline">{copy.requires}: </dt>
                        <dd className="inline font-mono text-xs">
                          <bdi dir="ltr">{item.requires.join(", ")}</bdi>
                        </dd>
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <dt className="inline">{copy.lastCheck}: </dt>
                      <dd className="inline">
                        {item.lastCheck ? (
                          <>
                            <Time value={item.lastCheck.at} format={format} />
                            {" · "}
                            {copy.outcome[item.lastCheck.outcome]}
                            {" · "}
                            <bdi>{item.lastCheck.detail}</bdi>
                          </>
                        ) : (
                          copy.neverChecked
                        )}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
              {item.built && (
                <div className="md:self-center">
                  <CheckIntegration
                    integrationKey={item.key}
                    integrationName={name}
                    locale={locale}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
