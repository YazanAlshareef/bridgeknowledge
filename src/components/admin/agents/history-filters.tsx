import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Locale } from "@/lib/locale";
import {
  AI_AGENT_EVENT_TYPES,
  AI_EXECUTION_STATUSES,
} from "@/server/domain/ai-agents";

import { AGENTS_COPY } from "./agents-copy";
import Link from "next/link";

export interface HistoryValues {
  agent?: string;
  status?: string;
  eventType?: string;
  from?: string;
  to?: string;
  q?: string;
}

/**
 * The search form is a plain GET form: the filters live in the address, it
 * works with scripting off, and a search can be shared or bookmarked.
 */
export function HistoryFilters({
  values,
  agents,
  locale,
}: {
  values: HistoryValues;
  agents: { key: string; name: string }[];
  locale: Locale;
}) {
  const copy = AGENTS_COPY[locale];
  const h = copy.history;
  return (
    <form
      method="get"
      action="/admin/agents/history"
      aria-label={h.filters}
      className="border-line bg-surface rounded-card grid gap-4 border p-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      <Select label={h.agent} name="agent" defaultValue={values.agent ?? ""}>
        <option value="">{h.anyAgent}</option>
        {agents.map((agent) => (
          <option key={agent.key} value={agent.key}>
            {agent.name}
          </option>
        ))}
      </Select>
      <Select label={h.status} name="status" defaultValue={values.status ?? ""}>
        <option value="">{h.anyStatus}</option>
        {AI_EXECUTION_STATUSES.map((status) => (
          <option key={status} value={status}>
            {copy.executionStatus[status]}
          </option>
        ))}
      </Select>
      <Select
        label={h.eventType}
        name="eventType"
        defaultValue={values.eventType ?? ""}
      >
        <option value="">{h.anyEvent}</option>
        {AI_AGENT_EVENT_TYPES.map((type) => (
          <option key={type} value={type}>
            {copy.events[type]}
          </option>
        ))}
      </Select>
      <Input
        label={h.from}
        name="from"
        type="date"
        defaultValue={values.from ?? ""}
      />
      <Input
        label={h.to}
        name="to"
        type="date"
        defaultValue={values.to ?? ""}
      />
      <Input
        label={h.search}
        hint={h.searchHint}
        name="q"
        type="search"
        maxLength={100}
        defaultValue={values.q ?? ""}
      />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
        <Button type="submit">{h.apply}</Button>
        <Link href="/admin/agents/history" className={buttonClassName("ghost")}>
          {h.clear}
        </Link>
      </div>
    </form>
  );
}
