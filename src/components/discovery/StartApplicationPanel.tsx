"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatMoney } from "@/lib/format-money";
import type { Locale } from "@/lib/locale";
import type {
  AccommodationSummary,
  CourseSummary,
} from "@/server/services/school-search.types";

import { useApplySelection } from "./apply-selection";
import { priceUnitLabel } from "./catalog-labels";
import { applicationErrorMessage, SCHOOL_COPY } from "./school-copy";

/**
 * A school's own name inside an option's text. It is usually English in an
 * Arabic list, and a first-strong isolate keeps its punctuation and the price
 * after it from being reordered around it.
 */
const isolate = (text: string) => `\u2068${text}\u2069`;

export interface StartApplicationPanelProps {
  schoolSlug: string;
  courses: CourseSummary[];
  accommodations: AccommodationSummary[];
  /**
   * Who is looking. A student or a parent can start an application; an
   * agent can, but only for a linked student (`ApplicationService.create`).
   * Anyone else signed in gets an explanation instead of a button the
   * server would refuse.
   */
  viewer: "anonymous" | "applicant" | "agent" | "other";
  /**
   * The students this viewer may apply for: a parent's ACTIVE guardianships
   * (D-0023) or an agent's ACTIVE links (D-0026). Empty for everyone else.
   */
  linkedStudents?: { id: string; name: string }[];
  locale?: Locale;
}

/**
 * Choose a course, optionally an accommodation, and start an application.
 *
 * The quote is captured server-side at the moment of submission, in the
 * course's own currency; this panel only tells the service which course was
 * picked and never sends a price. See `ApplicationService.create`.
 *
 * The chosen course and accommodation live in `ApplySelectionProvider`, so the
 * "Select" buttons on the course and accommodation cards fill this form in.
 * Accommodation is paid to the school and is NOT part of the quote the service
 * captures, and the form says so beside the field.
 *
 * W6 rebuilds this into the course page and an apply sheet.
 */
export function StartApplicationPanel({
  schoolSlug,
  courses,
  accommodations,
  viewer,
  linkedStudents = [],
  locale = "en",
}: StartApplicationPanelProps) {
  const copy = SCHOOL_COPY[locale].apply;
  const signedIn = viewer !== "anonymous";
  const router = useRouter();
  const { courseId, selectCourse, accommodationId, setAccommodationId } =
    useApplySelection();
  // "" means a parent applying for themselves. An agent always applies for
  // someone, so it starts on its first linked student.
  const [applyFor, setApplyFor] = useState(
    viewer === "agent" ? (linkedStudents[0]?.id ?? "") : "",
  );
  // An agent with nobody to apply for gets an explanation, not a button.
  const agentWithoutStudents =
    viewer === "agent" && linkedStudents.length === 0;
  const selectedCourse = courses.find((c) => c.id === courseId) ?? courses[0];
  const [durationWeeks, setDurationWeeks] = useState(
    String(selectedCourse?.minWeeks ?? 2),
  );
  // Choosing a different course (here, or from a card) starts its duration at
  // that course's shortest. Adjusted during render, not in an effect, so no
  // frame shows the old course's weeks.
  const [durationFor, setDurationFor] = useState(selectedCourse?.id);
  if (selectedCourse && durationFor !== selectedCourse.id) {
    setDurationFor(selectedCourse.id);
    setDurationWeeks(String(selectedCourse.minWeeks));
  }
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // False until the page is interactive. Exposed as `data-hydrated` so a test
  // can tell that a choice made now will not be reset by hydration.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (courses.length === 0 || !selectedCourse) return null;

  async function onSubmit() {
    if (pending) return;
    if (!signedIn) {
      router.push(`/login?next=/schools/${schoolSlug}`);
      return;
    }

    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/v1/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courseId: selectedCourse!.id,
          ...(accommodationId ? { accommodationId } : {}),
          ...(applyFor ? { studentUserId: applyFor } : {}),
          durationWeeks: Number(durationWeeks) || undefined,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        data?: { id: string };
        error?: { code?: unknown; message?: unknown };
      } | null;
      if (!response.ok || !payload?.data?.id) {
        setError(applicationErrorMessage(locale, payload?.error));
        setPending(false);
        return;
      }

      router.push(`/applications/${payload.data.id}`);
    } catch {
      setError(SCHOOL_COPY[locale].errors.network);
      setPending(false);
    }
  }

  const weeksHint = copy.durationHint(
    selectedCourse.minWeeks,
    selectedCourse.maxWeeks,
  );

  return (
    <section
      id="apply"
      aria-labelledby="apply-heading"
      data-hydrated={hydrated}
      className="border-line bg-surface rounded-card border p-5"
    >
      <Heading level={2} size="h3" id="apply-heading">
        {copy.heading}
      </Heading>
      {viewer !== "other" && !agentWithoutStudents && (
        <p className="text-ink-muted mt-1 text-sm">{copy.lead}</p>
      )}

      <div className="mt-5 space-y-4">
        {linkedStudents.length > 0 && (
          <Select
            id="apply-for"
            label={copy.applyingFor}
            value={applyFor}
            onChange={(event) => setApplyFor(event.target.value)}
          >
            {viewer !== "agent" && <option value="">{copy.myself}</option>}
            {linkedStudents.map((student) => (
              <option key={student.id} value={student.id}>
                {student.name}
              </option>
            ))}
          </Select>
        )}

        <Select
          id="apply-course"
          label={copy.course}
          value={selectedCourse.id}
          onChange={(event) => selectCourse(event.target.value)}
        >
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {`${isolate(course.name)}, ${formatMoney(
                course.priceAmountMinor,
                course.priceCurrency,
                locale,
              )} ${priceUnitLabel(course.priceUnit, locale === "ar")}`}
            </option>
          ))}
        </Select>

        <Input
          id="apply-duration"
          type="number"
          inputMode="numeric"
          label={copy.duration}
          hint={weeksHint}
          min={selectedCourse.minWeeks}
          max={selectedCourse.maxWeeks ?? undefined}
          value={durationWeeks}
          onChange={(event) => setDurationWeeks(event.target.value)}
        />

        {accommodations.length > 0 && (
          <Select
            id="apply-accommodation"
            label={copy.accommodation}
            hint={copy.accommodationHint}
            value={accommodationId}
            onChange={(event) => setAccommodationId(event.target.value)}
          >
            <option value="">{copy.noAccommodation}</option>
            {accommodations.map((accommodation) => (
              <option key={accommodation.id} value={accommodation.id}>
                {`${isolate(accommodation.name)}, ${formatMoney(
                  accommodation.priceAmountMinor,
                  accommodation.priceCurrency,
                  locale,
                )} ${priceUnitLabel(accommodation.priceUnit, locale === "ar")}`}
              </option>
            ))}
          </Select>
        )}
      </div>

      {viewer === "other" ? (
        <p className="bg-surface-sunken text-ink rounded-control mt-5 p-3 text-sm">
          {copy.otherRole}
        </p>
      ) : agentWithoutStudents ? (
        <p className="bg-surface-sunken text-ink rounded-control mt-5 p-3 text-sm">
          {copy.agentNoStudents}
        </p>
      ) : (
        <>
          {error && (
            <p
              role="alert"
              className="border-danger bg-danger-subtle text-ink rounded-control mt-5 flex items-start gap-2 border px-3 py-2 text-sm"
            >
              <Icon
                name="alert-triangle"
                size={16}
                className="text-danger mt-0.5 shrink-0"
              />
              <span>{error}</span>
            </p>
          )}
          <Button
            onClick={onSubmit}
            loading={pending}
            size="lg"
            className="mt-5 w-full"
          >
            {pending
              ? copy.starting
              : signedIn
                ? copy.start
                : copy.signInToStart}
          </Button>
        </>
      )}

      <p className="text-ink-muted mt-3 text-sm">{copy.priceLocked}</p>
    </section>
  );
}
