import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";

/**
 * The pieces `FamilyLinks` and `AgentLinks` share: they are the same consent
 * flow (a parent or an agent asks, the student answers, either side can end
 * it) and so they look the same. The words, the requests they send and the
 * rules about who sees what stay in the two components and the services
 * behind them; this file only draws.
 */

/** The confirmation under a request form. A `role="status"` paragraph. */
export function ConsentNotice({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="border-line bg-surface-sunken rounded-control text-ink mt-4 border p-3 text-sm leading-relaxed"
    >
      {children}
    </p>
  );
}

/** A failure under the form or the list. A `role="alert"` paragraph. */
export function ConsentError({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="border-danger bg-danger-subtle text-ink rounded-control mt-4 flex items-start gap-2 border px-3 py-2.5 text-sm"
    >
      <Icon
        name="alert-triangle"
        size={18}
        className="text-danger mt-0.5 shrink-0"
      />
      <span>{children}</span>
    </p>
  );
}

/**
 * One link: who it is with, what it is, its status as a badge (the words
 * carry the meaning; the dot is only an extra), and the actions the viewer
 * has on it. `request` is the sentence a student sees on a pending ask, kept
 * as its own element so it can be found by its words.
 */
export function ConsentLinkRow({
  name,
  request,
  meta,
  status,
  statusLabel,
  actions,
}: {
  name: string;
  request?: string;
  meta?: ReactNode;
  status: "active" | "pending";
  statusLabel: string;
  actions: ReactNode;
}) {
  return (
    <Card
      as="li"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4"
    >
      <div className="min-w-0">
        <p className="text-ink font-medium wrap-anywhere">
          <bdi>{name}</bdi>
          {request && (
            <span className="text-ink-muted font-normal"> {request}</span>
          )}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <Badge tone={status === "active" ? "success" : "warning"}>
            {statusLabel}
          </Badge>
          {meta && <span className="text-ink-muted text-sm">{meta}</span>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">{actions}</div>
    </Card>
  );
}
