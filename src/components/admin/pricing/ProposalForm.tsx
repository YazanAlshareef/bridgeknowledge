"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { postJson } from "@/components/admin/agents/post-json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/format-money";
import type { Locale } from "@/lib/locale";
import { PRICE_LIMITS, parseMajorToMinor } from "@/server/domain/pricing";

import { PRICING_COPY } from "./pricing-copy";

export interface CourseOption {
  id: string;
  /** "School: Course" */
  label: string;
  currency: string;
  priceMinor: number;
}

/**
 * Propose a price. What a person types ("1250.50") becomes exact integer minor
 * units here, using the course's own currency; a value that is not exact is
 * refused before it is sent, and the server checks again. Sending a proposal
 * changes no price.
 */
export function ProposalForm({
  courses,
  locale,
}: {
  courses: CourseOption[];
  locale: Locale;
}) {
  const copy = PRICING_COPY[locale];
  const router = useRouter();
  const [courseId, setCourseId] = useState("");
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    failed: boolean;
  } | null>(null);

  const course = courses.find((c) => c.id === courseId);
  const minor = course ? parseMajorToMinor(amount, course.currency) : null;
  const valid = minor !== null && minor > 0 && minor <= PRICE_LIMITS.maxMinor;
  const showError = amount.trim() !== "" && course && !valid;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !course || !valid) return;
    // React clears `currentTarget` once the handler awaits, so keep the form.
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    setPending(true);
    setMessage(null);
    const result = await postJson("/api/v1/admin/price-proposals", {
      courseId: course.id,
      proposedPriceMinor: minor,
      reason: (data.reason ?? "").trim(),
    });
    setPending(false);
    if (!result.ok) {
      setMessage({ text: copy.failed, failed: true });
      return;
    }
    setMessage({ text: copy.submitted, failed: false });
    setAmount("");
    form.reset();
    setCourseId("");
    router.refresh();
  }

  if (courses.length === 0) {
    return <p className="mt-3 text-sm">{copy.noCourses}</p>;
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Select
          label={copy.course}
          name="course"
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          required
        >
          <option value="">{copy.coursePlaceholder}</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} ({formatMoney(c.priceMinor, c.currency, locale)})
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Input
          label={`${copy.newPrice}${course ? ` (${course.currency})` : ""}`}
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          hint={copy.newPriceHint}
          error={showError ? copy.invalidAmount : undefined}
          disabled={!course}
          required
        />
        {course && valid && minor !== null && (
          <p className="text-ink-muted mt-2 text-sm" data-preview>
            {copy.preview}:{" "}
            <bdi>{formatMoney(minor, course.currency, locale)}</bdi>
          </p>
        )}
      </div>
      <div className="sm:col-span-2">
        <Textarea
          label={copy.reason}
          name="reason"
          rows={2}
          minLength={PRICE_LIMITS.reasonMin}
          maxLength={PRICE_LIMITS.reason}
          hint={copy.reasonHint}
          required
        />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" loading={pending} disabled={!course || !valid}>
          {copy.submit}
        </Button>
        <p role="status" className="text-sm">
          {message?.text}
        </p>
      </div>
    </form>
  );
}
