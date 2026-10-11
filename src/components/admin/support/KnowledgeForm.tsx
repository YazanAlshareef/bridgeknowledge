"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import {
  KNOWLEDGE_AUDIENCES,
  KNOWLEDGE_KINDS,
} from "@/server/domain/knowledge";

import { ADMIN_SUPPORT_COPY } from "./admin-support-copy";

export interface KnowledgeValues {
  id?: string;
  key: string;
  kind: string;
  audience: string;
  titleEn: string;
  titleAr: string | null;
  bodyEn: string;
  bodyAr: string | null;
  sourceUrl: string | null;
  sourceNote: string | null;
  ownerName: string;
}

const EMPTY: KnowledgeValues = {
  key: "",
  kind: "faq",
  audience: "internal",
  titleEn: "",
  titleAr: "",
  bodyEn: "",
  bodyAr: "",
  sourceUrl: "",
  sourceNote: "",
  ownerName: "",
};

/** Create or edit one article. Empty optional fields are sent as "not set". */
export function KnowledgeForm({
  initial = EMPTY,
  locale,
  onDone,
}: {
  initial?: KnowledgeValues;
  locale: Locale;
  onDone?: () => void;
}) {
  const copy = ADMIN_SUPPORT_COPY[locale].knowledge;
  const f = copy.fields;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const editing = Boolean(initial.id);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const d = Object.fromEntries(new FormData(event.currentTarget)) as Record<
      string,
      string
    >;
    const optional = (v: string | undefined) =>
      v && v.trim() ? v.trim() : null;
    const body = {
      ...(editing ? {} : { key: d.key }),
      kind: d.kind,
      audience: d.audience,
      titleEn: d.titleEn,
      titleAr: optional(d.titleAr),
      bodyEn: d.bodyEn,
      bodyAr: optional(d.bodyAr),
      sourceUrl: optional(d.sourceUrl),
      sourceNote: optional(d.sourceNote),
      ownerName: d.ownerName,
    };
    setPending(true);
    setError(false);
    try {
      const response = await fetch(
        editing
          ? `/api/v1/admin/knowledge/${initial.id}`
          : "/api/v1/admin/knowledge",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) {
        setError(true);
        return;
      }
      router.refresh();
      onDone?.();
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
      {!editing && (
        <Input
          label={f.key}
          name="key"
          defaultValue={initial.key}
          wrapperClassName="sm:col-span-2"
        />
      )}
      <Select label={f.kind} name="kind" defaultValue={initial.kind}>
        {KNOWLEDGE_KINDS.map((k) => (
          <option key={k} value={k}>
            {copy.kinds[k]}
          </option>
        ))}
      </Select>
      <Select
        label={f.audience}
        name="audience"
        defaultValue={initial.audience}
      >
        {KNOWLEDGE_AUDIENCES.map((a) => (
          <option key={a} value={a}>
            {copy.audiences[a]}
          </option>
        ))}
      </Select>
      <Input label={f.titleEn} name="titleEn" defaultValue={initial.titleEn} />
      <Input
        label={f.titleAr}
        name="titleAr"
        defaultValue={initial.titleAr ?? ""}
        dir="rtl"
      />
      <Textarea
        label={f.bodyEn}
        name="bodyEn"
        rows={6}
        defaultValue={initial.bodyEn}
      />
      <Textarea
        label={f.bodyAr}
        name="bodyAr"
        rows={6}
        defaultValue={initial.bodyAr ?? ""}
        dir="rtl"
      />
      <Input
        label={f.sourceUrl}
        name="sourceUrl"
        type="url"
        defaultValue={initial.sourceUrl ?? ""}
      />
      <Input
        label={f.sourceNote}
        name="sourceNote"
        defaultValue={initial.sourceNote ?? ""}
      />
      <Input
        label={f.ownerName}
        name="ownerName"
        defaultValue={initial.ownerName}
        wrapperClassName="sm:col-span-2"
      />
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" loading={pending}>
          {pending ? copy.saving : copy.save}
        </Button>
        {onDone && (
          <Button type="button" variant="ghost" onClick={onDone}>
            {copy.cancel}
          </Button>
        )}
        <p role="alert" className="text-sm">
          {error ? copy.failed : null}
        </p>
      </div>
    </form>
  );
}
