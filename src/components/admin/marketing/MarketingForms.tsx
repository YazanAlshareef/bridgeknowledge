"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { postJson } from "@/components/admin/agents/post-json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Locale } from "@/lib/locale";
import {
  MARKETING_CHANNELS,
  MARKETING_LIMITS,
} from "@/server/domain/marketing";

import { MARKETING_COPY } from "./marketing-copy";

type Message = { text: string; failed: boolean } | null;

/**
 * Two ways to get a draft: ask the agent to write one from a school's
 * catalogue facts, or write one. Either only creates a DRAFT; the server
 * checks the administrator and every field, and the message below says what it
 * answered.
 */
export function MarketingForms({
  schools,
  locale,
}: {
  schools: { id: string; name: string }[];
  locale: Locale;
}) {
  const copy = MARKETING_COPY[locale];
  const router = useRouter();
  const [pending, setPending] = useState<"prepare" | "create" | null>(null);
  const [message, setMessage] = useState<Message>(null);

  async function submit(
    event: FormEvent<HTMLFormElement>,
    mode: "prepare" | "create",
  ) {
    event.preventDefault();
    if (pending) return;
    // React clears `currentTarget` once the handler awaits, so keep the form.
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    setPending(mode);
    setMessage(null);
    const result = await postJson("/api/v1/admin/marketing", {
      mode,
      ...data,
    });
    setPending(null);
    if (!result.ok) {
      setMessage({ text: copy.failed, failed: true });
      return;
    }
    setMessage({
      text: mode === "prepare" ? copy.prepared : copy.saved,
      failed: false,
    });
    if (mode === "create") form.reset();
    router.refresh();
  }

  const channelOptions = MARKETING_CHANNELS.map((c) => (
    <option key={c} value={c}>
      {copy.channels[c]}
    </option>
  ));
  const languageOptions = (["en", "ar"] as const).map((l) => (
    <option key={l} value={l}>
      {copy.languages[l]}
    </option>
  ));

  return (
    <div className="mt-6 grid gap-10">
      <section aria-labelledby="prepare-heading">
        <h2 id="prepare-heading" className="text-h3 font-semibold">
          {copy.prepareTitle}
        </h2>
        {schools.length === 0 ? (
          <p className="mt-3 text-sm">{copy.noSchools}</p>
        ) : (
          <form
            onSubmit={(e) => submit(e, "prepare")}
            className="mt-3 grid gap-4 sm:grid-cols-3"
          >
            <div className="sm:col-span-3">
              <Select
                label={copy.school}
                name="schoolId"
                required
                defaultValue=""
              >
                <option value="">{copy.schoolPlaceholder}</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <Select label={copy.channel} name="channel" defaultValue="website">
              {channelOptions}
            </Select>
            <Select label={copy.language} name="locale" defaultValue={locale}>
              {languageOptions}
            </Select>
            <div className="flex items-end">
              <Button type="submit" loading={pending === "prepare"}>
                {copy.prepare}
              </Button>
            </div>
          </form>
        )}
      </section>

      <section aria-labelledby="write-heading">
        <h2 id="write-heading" className="text-h3 font-semibold">
          {copy.writeTitle}
        </h2>
        <form
          onSubmit={(e) => submit(e, "create")}
          className="mt-3 grid gap-4 sm:grid-cols-2"
        >
          <Select label={copy.channel} name="channel" defaultValue="website">
            {channelOptions}
          </Select>
          <Select label={copy.language} name="locale" defaultValue={locale}>
            {languageOptions}
          </Select>
          <div className="sm:col-span-2">
            <Input
              label={copy.titleField}
              name="title"
              dir="auto"
              maxLength={MARKETING_LIMITS.title}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <Textarea
              label={copy.bodyField}
              name="body"
              dir="auto"
              rows={4}
              maxLength={MARKETING_LIMITS.body}
              hint={copy.bodyHint}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" loading={pending === "create"}>
              {copy.save}
            </Button>
          </div>
        </form>
      </section>
      <p role="status" className="text-sm">
        {message?.text}
      </p>
    </div>
  );
}
