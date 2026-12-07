import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Heading } from "@/components/ui/heading";
import { TextLink } from "@/components/ui/text-link";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";
import type { WatchLevel } from "@/server/domain/agent-watch";
import type { AgentWatch } from "@/server/services/agent-watch.service";

import { AGENT_WATCH_COPY } from "./agent-watch-copy";

const TONE: Record<WatchLevel, BadgeTone> = {
  ok: "success",
  attention: "warning",
  down: "danger",
  off: "neutral",
};

/**
 * One verdict on whether the agents are actually working (D-0074), at the top
 * of the Control Room. The level is said in words, not only by colour, and
 * every reason is listed; the detail lives on the runtime page.
 */
export function AgentWatchPanel({
  watch,
  locale,
  lastTickLabel,
}: {
  watch: AgentWatch;
  locale: Locale;
  /** The last tick, already formatted for this locale, or null. */
  lastTickLabel: string | null;
}) {
  const copy = AGENT_WATCH_COPY[locale];
  const level = copy.levels[watch.level];
  return (
    <section
      aria-labelledby="watch-title"
      data-watch-level={watch.level}
      className={cn(
        "border-line bg-surface rounded-card mt-8 border border-t-4 p-4 sm:p-6",
        watch.level === "ok" ? "border-t-accent" : "border-t-accent-2",
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Heading level={2} size="h3" id="watch-title">
          {copy.heading}
        </Heading>
        <Badge tone={TONE[watch.level]}>{level.title}</Badge>
      </div>
      <p className="text-ink-muted mt-2 text-sm leading-relaxed">
        {level.body}
      </p>
      {watch.reasons.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 ps-5 text-sm">
          {watch.reasons.map((reason) => (
            <li key={reason.code} data-reason={reason.code}>
              {copy.reasons[reason.code](reason.count ?? 0)}
            </li>
          ))}
        </ul>
      )}
      <p className="text-ink-muted mt-3 text-sm">
        {lastTickLabel ? copy.lastTick(lastTickLabel) : copy.noTick}{" "}
        <TextLink href="/admin/runtime">{copy.runtimeLink}</TextLink>
      </p>
      <p className="text-ink-muted mt-2 text-xs">{copy.monitorHint}</p>
    </section>
  );
}
