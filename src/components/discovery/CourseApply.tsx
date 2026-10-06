"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { Button, buttonClassName } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { TextLink } from "@/components/ui/text-link";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import { direction, type Locale } from "@/lib/locale";
import type {
  AccommodationSummary,
  CourseSummary,
} from "@/server/services/school-search.types";

import { useHydrated } from "./use-hydrated";
import { priceUnitLabel } from "./catalog-labels";
import { COURSE_COPY } from "./course-copy";
import {
  courseApplyReturnPath,
  quoteForInput,
  weeksPresets,
  type ParsedCourseApplyChoice,
} from "./course-page";
import { QuoteSummary } from "./QuoteSummary";
import { applicationErrorMessage, SCHOOL_COPY } from "./school-copy";
import { loginHref } from "./school-sections";

/**
 * A name inside an option's text. It is usually English in an Arabic list, and
 * a first-strong isolate keeps its punctuation and the price after it from
 * being reordered around it.
 */
const isolate = (text: string) => `⁨${text}⁩`;

/** `lg`: where the apply card sits beside the page and the phone bar gives way. */
const DESKTOP = "(min-width: 64rem)";

function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(DESKTOP);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );
}

export interface CourseApplyProps {
  course: CourseSummary;
  schoolSlug: string;
  accommodations: AccommodationSummary[];
  /**
   * Who is looking. A student or a parent can start an application; an agent
   * can, but only for a linked student (`ApplicationService.create`). Anyone
   * else signed in gets an explanation instead of a button the server would
   * refuse.
   */
  viewer: "anonymous" | "applicant" | "agent" | "other";
  /** A parent's ACTIVE guardianships (D-0023) or an agent's ACTIVE links (D-0026). */
  linkedStudents?: { id: string; name: string }[];
  locale?: Locale;
  /** The choice carried back from signing in, already checked against this course. */
  initial: ParsedCourseApplyChoice;
}

interface FieldsProps {
  idPrefix: string;
  course: CourseSummary;
  accommodations: AccommodationSummary[];
  viewer: CourseApplyProps["viewer"];
  linkedStudents: { id: string; name: string }[];
  locale: Locale;
  weeksText: string;
  weeksError: string | undefined;
  onWeeks: (text: string) => void;
  accommodationId: string;
  onAccommodation: (id: string) => void;
  applyFor: string;
  onApplyFor: (id: string) => void;
}

/**
 * The controls the sidebar card and the phone sheet share. Each draws its own
 * copy (only one is ever on screen), so every id and the radio group's name
 * carry a per-instance prefix.
 */
function Fields({
  idPrefix,
  course,
  accommodations,
  viewer,
  linkedStudents,
  locale,
  weeksText,
  weeksError,
  onWeeks,
  accommodationId,
  onAccommodation,
  applyFor,
  onApplyFor,
}: FieldsProps) {
  const copy = COURSE_COPY[locale].apply;
  const school = SCHOOL_COPY[locale].apply;
  const isAr = locale === "ar";
  const comma = isAr ? "، " : ", ";
  const fixedLength =
    course.maxWeeks !== null && course.maxWeeks === course.minWeeks;
  const presets = weeksPresets(course);

  return (
    <div className="space-y-4">
      {linkedStudents.length > 0 && (
        <Select
          id={`${idPrefix}-for`}
          label={school.applyingFor}
          value={applyFor}
          onChange={(event) => onApplyFor(event.target.value)}
        >
          {viewer !== "agent" && <option value="">{school.myself}</option>}
          {linkedStudents.map((student) => (
            <option key={student.id} value={student.id}>
              {student.name}
            </option>
          ))}
        </Select>
      )}

      {fixedLength ? (
        <p className="text-ink text-sm">
          {copy.weeksFixed(copy.weeksLabel(course.minWeeks))}
        </p>
      ) : (
        <div className="space-y-3">
          <Input
            id={`${idPrefix}-weeks`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            label={copy.weeks}
            hint={school.durationHint(course.minWeeks, course.maxWeeks)}
            error={weeksError}
            value={weeksText}
            onChange={(event) => onWeeks(event.target.value)}
            className="tabular-nums"
          />
          {presets.length > 1 && (
            <fieldset className="min-w-0">
              <legend className="text-ink-muted mb-2 text-sm">
                {copy.presets}
              </legend>
              <div className="flex flex-wrap gap-2">
                {presets.map((n) => (
                  <FilterChip
                    key={n}
                    type="radio"
                    name={`${idPrefix}-weeks-preset`}
                    checked={weeksText.trim() === String(n)}
                    onChange={() => onWeeks(String(n))}
                    className="tabular-nums"
                  >
                    {copy.weeksLabel(n)}
                  </FilterChip>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}

      {accommodations.length > 0 && (
        <Select
          id={`${idPrefix}-accommodation`}
          label={school.accommodation}
          hint={school.accommodationHint}
          value={accommodationId}
          onChange={(event) => onAccommodation(event.target.value)}
        >
          <option value="">{school.noAccommodation}</option>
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
  );
}

/**
 * Choose the weeks (and optionally accommodation), see the quote, and start an
 * application for THIS course.
 *
 * From `lg` it is a card beside the page; below, a bar at the bottom with the
 * total and an "Apply" button opens the same controls in a sheet. One state
 * serves both, so the choice survives a resize. The quote is `computeQuote`,
 * the same function the server runs on submit, so the figure on screen is the
 * figure stored; the request carries the course, the weeks, and the optional
 * accommodation and student, never a price. Accommodation is paid to the
 * school and is shown beside the quote, not in it.
 *
 * Signed out, the primary action is a real link to sign in that returns to this
 * course with the choice in the query and `apply=1`, which reopens the sheet.
 */
export function CourseApply({
  course,
  schoolSlug,
  accommodations,
  viewer,
  linkedStudents = [],
  locale = "en",
  initial,
}: CourseApplyProps) {
  const copy = COURSE_COPY[locale];
  const school = SCHOOL_COPY[locale];
  const router = useRouter();
  const hydrated = useHydrated();
  const isDesktop = useIsDesktop();
  const headingId = useId();
  const idPrefix = useId();

  const [weeksText, setWeeksText] = useState(
    initial.weeks || String(course.minWeeks),
  );
  const [accommodationId, setAccommodationId] = useState(
    initial.accommodationId,
  );
  // "" means a parent applying for themselves. An agent always applies for
  // someone, so it starts on its first linked student.
  const [applyFor, setApplyFor] = useState(
    viewer === "agent" ? (linkedStudents[0]?.id ?? "") : "",
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{
    message: string;
    signIn: boolean;
  } | null>(null);
  // Whether the sheet was asked for (the bar's button, or `apply=1` after
  // signing in). It only shows below `lg`, where there is no card.
  const [sheetRequested, setSheetRequested] = useState(initial.open);
  const sheetOpen = sheetRequested && hydrated && !isDesktop;

  // `apply=1` has done its job once the sheet has had its chance to open;
  // leaving it would reopen the sheet on every reload.
  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("apply")) return;
    url.searchParams.delete("apply");
    window.history.replaceState(window.history.state, "", url);
  }, [hydrated]);

  const agentWithoutStudents =
    viewer === "agent" && linkedStudents.length === 0;
  const canApply = viewer !== "other" && !agentWithoutStudents;
  const signedIn = viewer !== "anonymous";

  const result = quoteForInput(course, weeksText);
  const quote = result.ok ? result.quote : null;
  const weeksError = result.ok
    ? undefined
    : copy.apply.weeksError(course.minWeeks, course.maxWeeks);
  const selectedAccommodation =
    accommodations.find((a) => a.id === accommodationId) ?? null;

  const signInHref = loginHref(
    courseApplyReturnPath(schoolSlug, course.slug, {
      weeks: result.ok ? weeksText.trim() : "",
      accommodationId,
    }),
  );

  async function onSubmit() {
    if (pending) return;
    if (!quote || quote.weeks === null) {
      setError({ message: copy.apply.weeksNeedsFix, signIn: false });
      return;
    }

    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/v1/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // No price travels: the service works the quote out from the course.
        body: JSON.stringify({
          courseId: course.id,
          durationWeeks: quote.weeks,
          ...(accommodationId ? { accommodationId } : {}),
          ...(applyFor ? { studentUserId: applyFor } : {}),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        data?: { id: string };
        error?: { code?: unknown; message?: unknown };
      } | null;
      if (!response.ok || !payload?.data?.id) {
        setError({
          message: applicationErrorMessage(locale, payload?.error, {
            weeks: { min: course.minWeeks, max: course.maxWeeks },
          }),
          signIn: payload?.error?.code === "unauthenticated",
        });
        setPending(false);
        return;
      }

      router.push(`/applications/${payload.data.id}`);
    } catch {
      setError({ message: school.errors.network, signIn: false });
      setPending(false);
    }
  }

  const fieldProps = {
    course,
    accommodations,
    viewer,
    linkedStudents,
    locale,
    weeksText,
    weeksError,
    onWeeks: setWeeksText,
    accommodationId,
    onAccommodation: setAccommodationId,
    applyFor,
    onApplyFor: setApplyFor,
  };

  /** The error panel and the primary action, in the card and at the sheet's foot. */
  const actions = (
    <div className="space-y-3">
      {error && (
        <p
          role="alert"
          className="border-danger bg-danger-subtle text-ink rounded-control flex items-start gap-2 border px-3 py-2 text-sm"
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
                  {school.errors.signIn}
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
          className="w-full"
        >
          {pending ? school.apply.starting : school.apply.start}
        </Button>
      ) : (
        // A real link: signing in needs no script, and it carries the choice
        // back to this course.
        <Link
          href={signInHref}
          prefetch={false}
          className={buttonClassName("primary", "w-full", "lg")}
        >
          {copy.apply.signInToApply}
        </Link>
      )}
    </div>
  );

  const explanation: ReactNode =
    viewer === "other" ? (
      <p className="bg-surface-sunken text-ink rounded-control mt-5 p-3 text-sm">
        {school.apply.otherRole}
      </p>
    ) : agentWithoutStudents ? (
      <p className="bg-surface-sunken text-ink rounded-control mt-5 p-3 text-sm">
        {school.apply.agentNoStudents}
      </p>
    ) : null;

  return (
    <>
      {/* The card sits beside the page from `lg`, sticky, and scrolls inside:
          on a short screen it is taller than the room under the header, and a
          pinned card taller than the screen hides its own button. Below `lg`
          the bar and sheet take over, so the card is not drawn; the one
          exception is the explanation a viewer who cannot apply is owed. */}
      <div
        className={cn(
          "lg:sticky lg:top-24 lg:-m-1 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto lg:p-1",
          canApply && "hidden lg:block",
        )}
      >
        <section
          id="apply"
          aria-labelledby={headingId}
          data-hydrated={hydrated}
          dir={direction(locale)}
          lang={locale}
          className="border-line bg-surface rounded-card border p-5"
        >
          <Heading level={2} size="h3" id={headingId}>
            {copy.apply.heading}
          </Heading>
          {canApply ? (
            <>
              <p className="text-ink-muted mt-1 text-sm">{copy.apply.lead}</p>
              <div className="mt-5">
                <Fields idPrefix={`${idPrefix}-card`} {...fieldProps} />
              </div>
              <div className="border-line mt-5 border-t pt-5">
                <QuoteSummary
                  course={course}
                  quote={quote}
                  accommodation={selectedAccommodation}
                  locale={locale}
                />
              </div>
              <div className="mt-5">{actions}</div>
              <p className="text-ink-muted mt-3 text-sm">
                {school.apply.priceLocked}
              </p>
            </>
          ) : (
            explanation
          )}
        </section>
      </div>

      {/* The bar's button opens the sheet, which needs a script, so it is drawn
          only once the page is live; before that a signed-out visitor gets the
          one thing that works without one, a link to sign in. A signed-in
          visitor has nothing to press until then, so no bar at all. */}
      {canApply && (hydrated || !signedIn) && (
        <>
          <StickyActionBar hideFrom="lg">
            <div
              dir={direction(locale)}
              lang={locale}
              className="flex w-full items-center justify-between gap-3"
            >
              <p className="text-ink min-w-0 text-sm font-medium tabular-nums">
                {quote
                  ? copy.apply.barTotal(
                      formatMoney(quote.totalMinor, quote.currency, locale),
                      quote.weeks !== null
                        ? copy.apply.weeksLabel(quote.weeks)
                        : null,
                    )
                  : copy.apply.barNoQuote}
              </p>
              {hydrated ? (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setSheetRequested(true)}
                  className={buttonClassName("primary", "shrink-0")}
                >
                  {copy.apply.applyBar}
                </button>
              ) : (
                <Link
                  href={signInHref}
                  prefetch={false}
                  className={buttonClassName("primary", "shrink-0")}
                >
                  {copy.apply.signInToApply}
                </Link>
              )}
            </div>
          </StickyActionBar>

          <Sheet
            open={sheetOpen}
            onClose={() => setSheetRequested(false)}
            title={copy.apply.sheetTitle}
            description={isolate(course.name)}
            locale={locale}
            footer={sheetOpen ? actions : undefined}
          >
            {sheetOpen && (
              <div dir={direction(locale)} lang={locale} className="space-y-5">
                <Fields idPrefix={`${idPrefix}-sheet`} {...fieldProps} />
                <div className="border-line border-t pt-5">
                  <QuoteSummary
                    course={course}
                    quote={quote}
                    accommodation={selectedAccommodation}
                    locale={locale}
                  />
                </div>
                <p className="text-ink-muted text-sm">
                  {school.apply.priceLocked}
                </p>
              </div>
            )}
          </Sheet>
        </>
      )}
    </>
  );
}
