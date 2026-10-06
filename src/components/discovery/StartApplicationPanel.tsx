"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, buttonClassName } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { TextLink } from "@/components/ui/text-link";
import { formatMoney } from "@/lib/format-money";
import type { Locale } from "@/lib/locale";
import type {
  AccommodationSummary,
  CourseSummary,
} from "@/server/services/school-search.types";

import { useApplySelection, useHydrated } from "./apply-selection";
import { courseTypeLabel, priceUnitLabel } from "./catalog-labels";
import { applicationErrorMessage, SCHOOL_COPY } from "./school-copy";
import { applyReturnPath, groupCourses, loginHref } from "./school-sections";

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
  const {
    courseId,
    selectCourse,
    accommodationId,
    setAccommodationId,
    initialWeeks,
  } = useApplySelection();
  const hydrated = useHydrated();
  // "" means a parent applying for themselves. An agent always applies for
  // someone, so it starts on its first linked student.
  const [applyFor, setApplyFor] = useState(
    viewer === "agent" ? (linkedStudents[0]?.id ?? "") : "",
  );
  // An agent with nobody to apply for gets an explanation, not a button.
  const agentWithoutStudents =
    viewer === "agent" && linkedStudents.length === 0;
  const canSubmit = viewer !== "other" && !agentWithoutStudents;

  // No course is chosen until the visitor chooses one (or comes back from
  // signing in with one): the panel never fills in a course for them.
  const selectedCourse = courses.find((c) => c.id === courseId);
  const [durationWeeks, setDurationWeeks] = useState(
    initialWeeks || (selectedCourse ? String(selectedCourse.minWeeks) : ""),
  );
  // Choosing a different course (here, or from a card) starts its duration at
  // that course's shortest. Adjusted during render, not in an effect, so no
  // frame shows the old course's weeks.
  const [durationFor, setDurationFor] = useState(selectedCourse?.id ?? "");
  if ((selectedCourse?.id ?? "") !== durationFor) {
    setDurationFor(selectedCourse?.id ?? "");
    setDurationWeeks(selectedCourse ? String(selectedCourse.minWeeks) : "");
  }
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{
    message: string;
    signIn: boolean;
  } | null>(null);
  // Set when Start is pressed with nothing chosen; clears itself the moment a
  // course is.
  const [courseMissing, setCourseMissing] = useState(false);

  if (courses.length === 0) return null;

  // Where signing in leads back to: this panel, with the choice made so far.
  const returnPath = applyReturnPath(schoolSlug, {
    courseId: selectedCourse?.id ?? "",
    accommodationId,
    weeks: durationWeeks,
  });
  const signInHref = loginHref(returnPath);

  async function onSubmit() {
    if (pending) return;
    if (!selectedCourse) {
      setCourseMissing(true);
      document.getElementById("apply-course")?.focus();
      return;
    }

    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/v1/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          courseId: selectedCourse.id,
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
        setError({
          message: applicationErrorMessage(locale, payload?.error),
          signIn: payload?.error?.code === "unauthenticated",
        });
        setPending(false);
        return;
      }

      router.push(`/applications/${payload.data.id}`);
    } catch {
      setError({ message: SCHOOL_COPY[locale].errors.network, signIn: false });
      setPending(false);
    }
  }

  const weeksHint = selectedCourse
    ? copy.durationHint(selectedCourse.minWeeks, selectedCourse.maxWeeks)
    : copy.durationNeedsCourse;
  const comma = locale === "ar" ? "، " : ", ";
  const isAr = locale === "ar";
  const courseOption = (course: CourseSummary) => (
    <option key={course.id} value={course.id}>
      {`${isolate(course.name)}${comma}${formatMoney(
        course.priceAmountMinor,
        course.priceCurrency,
        locale,
      )} ${priceUnitLabel(course.priceUnit, isAr)}`}
    </option>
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
      {canSubmit && <p className="text-ink-muted mt-1 text-sm">{copy.lead}</p>}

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
          value={selectedCourse?.id ?? ""}
          error={
            courseMissing && !selectedCourse ? copy.courseRequired : undefined
          }
          onChange={(event) => selectCourse(event.target.value)}
        >
          <option value="" disabled>
            {copy.chooseCourse}
          </option>
          {/* The same grouping as the cards: by type above six courses. */}
          {groupCourses(courses).map((group) =>
            group.type === null ? (
              group.courses.map(courseOption)
            ) : (
              <optgroup
                key={group.type}
                label={courseTypeLabel(group.type, isAr)}
              >
                {group.courses.map(courseOption)}
              </optgroup>
            ),
          )}
        </Select>

        <Input
          id="apply-duration"
          type="number"
          inputMode="numeric"
          label={copy.duration}
          hint={weeksHint}
          disabled={!selectedCourse}
          min={selectedCourse?.minWeeks}
          max={selectedCourse?.maxWeeks ?? undefined}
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
                {`${isolate(accommodation.name)}${comma}${formatMoney(
                  accommodation.priceAmountMinor,
                  accommodation.priceCurrency,
                  locale,
                )} ${priceUnitLabel(accommodation.priceUnit, isAr)}`}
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
              <span>
                {error.message}
                {error.signIn && (
                  <>
                    {" "}
                    <TextLink href={signInHref} locale={locale}>
                      {SCHOOL_COPY[locale].errors.signIn}
                    </TextLink>
                  </>
                )}
              </span>
            </p>
          )}
          {signedIn ? (
            <Button
              onClick={onSubmit}
              loading={pending}
              size="lg"
              className="mt-5 w-full"
            >
              {pending ? copy.starting : copy.start}
            </Button>
          ) : (
            // A real link: signing in needs no script, and it carries the
            // choice made so far back to this panel.
            <Link
              href={signInHref}
              prefetch={false}
              className={buttonClassName("primary", "mt-5 w-full", "lg")}
            >
              {copy.signInToStart}
            </Link>
          )}
        </>
      )}

      {canSubmit && (
        <p className="text-ink-muted mt-3 text-sm">{copy.priceLocked}</p>
      )}
    </section>
  );
}
