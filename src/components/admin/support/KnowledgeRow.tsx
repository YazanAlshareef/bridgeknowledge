"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/locale";

import { ADMIN_SUPPORT_COPY } from "./admin-support-copy";
import { KnowledgeForm, type KnowledgeValues } from "./KnowledgeForm";

/** One article: its state in words, and the things staff can do to it. */
export function KnowledgeRow({
  article,
  status,
  origin,
  verifiedAt,
  version,
  locale,
}: {
  article: KnowledgeValues & { id: string };
  status: string;
  origin: string;
  verifiedAt: string | null;
  version: number;
  locale: Locale;
}) {
  const copy = ADMIN_SUPPORT_COPY[locale].knowledge;
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState(false);

  async function act(action: "verify" | "retire") {
    if (pending) return;
    setPending(action);
    setError(false);
    try {
      const response = await fetch(
        `/api/v1/admin/knowledge/${article.id}/${action}`,
        { method: "POST" },
      );
      if (!response.ok) setError(true);
      else router.refresh();
    } catch {
      setError(true);
    } finally {
      setPending(null);
    }
  }

  return (
    <li data-article={article.key} className="p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">
          <bdi>{article.titleEn}</bdi>
        </span>
        <Badge
          tone={
            status === "verified"
              ? "success"
              : status === "retired"
                ? "neutral"
                : "warning"
          }
        >
          {copy.statuses[status] ?? status}
        </Badge>
        <Badge tone="neutral">
          {copy.audiences[article.audience]?.split(" (")[0] ?? article.audience}
        </Badge>
      </div>
      <p className="text-ink-muted mt-1">
        <span className="font-mono text-xs">
          <bdi dir="ltr">{article.key}</bdi>
        </span>{" "}
        · {copy.kinds[article.kind] ?? article.kind} ·{" "}
        {copy.origin[origin] ?? origin} · {copy.version(version)} ·{" "}
        <bdi>{article.ownerName}</bdi> ·{" "}
        {verifiedAt ? copy.verifiedOn(verifiedAt) : copy.notVerified}
      </p>
      {status !== "retired" && !editing && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditing(true)}
          >
            {copy.edit}
          </Button>
          {status !== "verified" && (
            <Button
              variant="secondary"
              size="sm"
              loading={pending === "verify"}
              onClick={() => act("verify")}
              aria-label={`${copy.verify}: ${article.titleEn}`}
            >
              {copy.verify}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            loading={pending === "retire"}
            onClick={() => act("retire")}
            aria-label={`${copy.retire}: ${article.titleEn}`}
          >
            {copy.retire}
          </Button>
          <p role="alert" className="text-sm">
            {error ? copy.failed : null}
          </p>
        </div>
      )}
      {editing && (
        <div className="mt-4">
          <KnowledgeForm
            initial={article}
            locale={locale}
            onDone={() => setEditing(false)}
          />
        </div>
      )}
    </li>
  );
}
