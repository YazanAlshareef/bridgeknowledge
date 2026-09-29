"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format-money";
import type { Locale } from "@/lib/locale";
import type {
  AccommodationSummary,
  CourseSummary,
} from "@/server/services/school-search.types";
import { FIELD_CLASS } from "@/components/ui/field";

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
 * course's own currency — this panel only tells the service which course was
 * picked; it never sends a price. See `ApplicationService.create`.
 */
export function StartApplicationPanel({
  schoolSlug,
  courses,
  accommodations,
  viewer,
  linkedStudents = [],
  locale = "en",
}: StartApplicationPanelProps) {
  const signedIn = viewer !== "anonymous";
  const router = useRouter();
  const isAr = locale === "ar";
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [accommodationId, setAccommodationId] = useState("");
  // "" means a parent applying for themselves. An agent always applies for
  // someone, so it starts on its first linked student.
  const [applyFor, setApplyFor] = useState(
    viewer === "agent" ? (linkedStudents[0]?.id ?? "") : "",
  );
  // An agent with nobody to apply for gets an explanation, not a button.
  const agentWithoutStudents =
    viewer === "agent" && linkedStudents.length === 0;
  const [durationWeeks, setDurationWeeks] = useState(
    String(courses[0]?.minWeeks ?? 2),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (courses.length === 0) return null;

  const selectedCourse = courses.find((c) => c.id === courseId);

  async function onSubmit() {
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
          courseId,
          ...(accommodationId ? { accommodationId } : {}),
          ...(applyFor ? { studentUserId: applyFor } : {}),
          durationWeeks: Number(durationWeeks) || undefined,
        }),
      });

      const payload = await response.json();
      if (!response.ok) {
        setError(payload?.error?.message ?? "Could not start the application.");
        setPending(false);
        return;
      }

      router.push(`/applications/${payload.data.id}`);
    } catch {
      setError("Could not reach the server. Check your connection.");
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="apply-heading"
      className="border-border-subtle bg-surface-raised rounded-token-lg border p-5 sm:p-6"
    >
      <h2 id="apply-heading" className="text-ink text-lg font-semibold">
        {isAr ? "ابدأ طلبك" : "Start an application"}
      </h2>

      {error && (
        <p
          role="alert"
          className="rounded-token border-danger/30 bg-danger/10 text-danger mt-3 border px-3 py-2 text-sm"
        >
          {error}
        </p>
      )}

      {linkedStudents.length > 0 && (
        <div className="mt-4">
          <label
            htmlFor="apply-for"
            className="text-ink mb-1 block text-sm font-medium"
          >
            {isAr ? "التقديم عن" : "Applying for"}
          </label>
          <select
            id="apply-for"
            value={applyFor}
            onChange={(event) => setApplyFor(event.target.value)}
            className={FIELD_CLASS}
          >
            {viewer !== "agent" && (
              <option value="">{isAr ? "نفسي" : "Myself"}</option>
            )}
            {linkedStudents.map((student) => (
              <option key={student.id} value={student.id}>
                {student.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="apply-course"
            className="text-ink mb-1 block text-sm font-medium"
          >
            {isAr ? "الدورة" : "Course"}
          </label>
          <select
            id="apply-course"
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              const course = courses.find((c) => c.id === e.target.value);
              if (course) setDurationWeeks(String(course.minWeeks));
            }}
            className={FIELD_CLASS}
          >
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.name} —{" "}
                {formatMoney(
                  course.priceAmountMinor,
                  course.priceCurrency,
                  locale,
                )}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="apply-duration"
            className="text-ink mb-1 block text-sm font-medium"
          >
            {isAr ? "المدة (أسابيع)" : "Duration (weeks)"}
          </label>
          <input
            id="apply-duration"
            type="number"
            min={selectedCourse?.minWeeks ?? 1}
            max={selectedCourse?.maxWeeks ?? undefined}
            value={durationWeeks}
            onChange={(e) => setDurationWeeks(e.target.value)}
            className={FIELD_CLASS}
          />
        </div>

        {accommodations.length > 0 && (
          <div className="sm:col-span-2">
            <label
              htmlFor="apply-accommodation"
              className="text-ink mb-1 block text-sm font-medium"
            >
              {isAr ? "السكن (اختياري)" : "Accommodation (optional)"}
            </label>
            <select
              id="apply-accommodation"
              value={accommodationId}
              onChange={(e) => setAccommodationId(e.target.value)}
              className={FIELD_CLASS}
            >
              <option value="">
                {isAr ? "بدون سكن الآن" : "No accommodation for now"}
              </option>
              {accommodations.map((accommodation) => (
                <option key={accommodation.id} value={accommodation.id}>
                  {accommodation.name} —{" "}
                  {formatMoney(
                    accommodation.priceAmountMinor,
                    accommodation.priceCurrency,
                    locale,
                  )}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {viewer === "other" ? (
        <p className="border-border-subtle bg-surface-muted text-ink rounded-token mt-4 border p-3 text-sm">
          {isAr
            ? "بدء الطلب متاح لحسابات الطلاب وأولياء الأمور والمستشارين والوكالات. حسابات المعاهد ما تقدر تقدّم من هنا."
            : "Only a student, a parent, or a counsellor or agency can start an application. School accounts can't apply from here."}
        </p>
      ) : agentWithoutStudents ? (
        <p className="border-border-subtle bg-surface-muted text-ink rounded-token mt-4 border p-3 text-sm">
          {isAr
            ? "عشان تقدّم عن طالب، اطلب منه من لوحتك يسمح لك تمثّله، وبعد ما يوافق ارجع هنا."
            : "To apply for a student, ask them to let you represent them from your dashboard. Once they accept, come back here."}
        </p>
      ) : (
        <Button
          onClick={onSubmit}
          disabled={pending}
          className="mt-4 w-full sm:w-auto"
        >
          {pending
            ? isAr
              ? "جاري الإرسال…"
              : "Starting…"
            : signedIn
              ? isAr
                ? "بدء الطلب"
                : "Start application"
              : isAr
                ? "سجّل الدخول للبدء"
                : "Sign in to start"}
        </Button>
      )}

      <p className="text-ink-muted mt-3 text-sm">
        {isAr
          ? "السعر اللي تشوفه ينحفظ وقت تقديم طلبك، وأي تغيير بعدها في الأسعار ما يأثر عليه."
          : "The price shown is locked in at the moment you submit — a later catalogue change never alters it."}
      </p>
    </section>
  );
}
