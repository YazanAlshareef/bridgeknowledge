"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { Button, buttonClassName } from "@/components/ui/button";
import { ErrorSummary } from "@/components/ui/error-summary";
import { FilterChip } from "@/components/ui/filter-chip";
import { FORM_COPY } from "@/components/ui/form-copy";
import { FormNote } from "@/components/ui/form-note";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { TextLink } from "@/components/ui/text-link";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format-money";
import { direction, type Locale } from "@/lib/locale";
import type {
  AccommodationSummary,
  CourseSummary,
} from "@/server/services/school-search.types";

import { useHydrated } from "./use-hydrated";
import { COURSE_COPY } from "./course-copy";
import {
  courseApplyReturnPath,
  quoteForInput,
  weeksMatch,
  weeksPresets,
  type ParsedCourseApplyChoice,
} from "./course-page";
import { ApplicantOnlyNotice } from "./ApplicantOnly";
import { PriceNote } from "./PriceNote";
import { QuoteSummary, QuoteTotal, type NoQuote } from "./QuoteSummary";
import { applicationErrorMessage, SCHOOL_COPY } from "./school-copy";
import { loginHref } from "./school-sections";

/**
 * A name inside text of the page's own language. It is usually English in an
 * Arabic list, and a first-strong isolate keeps its punctuation from being
 * reordered around it.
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
  /** Raised each time "Start application" is refused for the weeks; 0 until then. */
  weeksRefusals: number;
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
  weeksRefusals,
  onWeeks,
  accommodationId,
  onAccommodation,
  applyFor,
  onApplyFor,
}: FieldsProps) {
  const ui = FORM_COPY[locale];
  const copy = COURSE_COPY[locale].apply;
  const school = SCHOOL_COPY[locale].apply;
  const fixedLength =
    course.maxWeeks !== null && course.maxWeeks === course.minWeeks;
  const presets = weeksPresets(course);

  return (
    <div className="space-y-4">
      {/* After a refused "Start application" the summary takes focus and links
          to the weeks field; it goes as soon as the weeks are right. */}
      <ErrorSummary
        title={ui.summaryTitle}
        errors={
          weeksRefusals > 0 && weeksError
            ? [{ id: `${idPrefix}-weeks`, message: weeksError }]
            : []
        }
        focusKey={weeksRefusals}
      />
      <FormNote locale={locale} />
      {linkedStudents.length > 0 && (
        <Select
          id={`${idPrefix}-for`}
          label={school.applyingFor}
          required
          autoComplete="off"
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
            enterKeyHint="done"
            required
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
                    checked={weeksMatch(weeksText, n)}
                    onChange={() => onWeeks(String(n))}
                    size="md"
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
          optional={ui.optional}
          autoComplete="off"
          hint={school.accommodationHint}
          value={accommodationId}
          onChange={(event) => onAccommodation(event.target.value)}
        >
          <option value="">{school.noAccommodation}</option>
          {accommodations.map((accommodation) => (
            <option key={accommodation.id} value={accommodation.id}>
              {/* The name only: a price in the option is clipped in the narrow
                  card, and it appears under the quote the moment one is chosen. */}
              {isolate(accommodation.name)}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}

/**
 * The bar's "total · weeks" as two pieces that each stay whole when the line
 * wraps, with the separator travelling with the weeks: a wrap then leaves "· 2
 * weeks" on the next line rather than a dot dangling at the end of the first
 * (the sign-in label is wider than "Apply" and squeezes the text, in Arabic
 * above all).
 */
function barParts(text: string): ReactNode {
  const at = text.indexOf(" · ");
  if (at === -1) return <span className="whitespace-nowrap">{text}</span>;
  return (
    <>
      <span className="whitespace-nowrap">{text.slice(0, at)}</span>{" "}
      <span className="whitespace-nowrap">{`· ${text.slice(at + 3)}`}</span>
    </>
  );
}

/** Only these two units are ever quoted for a course (`computeQuote`). */
const isQuotable = (unit: string) =>
  unit === "per_week" || unit === "per_course";

/** What a 409 `quote_changed` carries: the course as it is now. */
type FreshCourse = Pick<
  CourseSummary,
  | "priceAmountMinor"
  | "priceCurrency"
  | "priceUnit"
  | "enrolmentFeeMinor"
  | "minWeeks"
  | "maxWeeks"
>;

const isFreshCourse = (value: unknown): value is FreshCourse => {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    Number.isSafeInteger(v.priceAmountMinor) &&
    typeof v.priceCurrency === "string" &&
    typeof v.priceUnit === "string" &&
    Number.isSafeInteger(v.enrolmentFeeMinor) &&
    Number.isSafeInteger(v.minWeeks) &&
    (v.maxWeeks === null || Number.isSafeInteger(v.maxWeeks))
  );
};

/**
 * Choose the weeks (and optionally accommodation), see the quote, and start an
 * application for THIS course.
 *
 * From `lg` it is a card beside the page; below, a bar at the bottom with the
 * total and an "Apply" button opens the same controls in a sheet. One state
 * serves both, so the choice survives a resize. The quote is `computeQuote`,
 * the same function the server runs on submit. The request carries the course,
 * the weeks, the optional accommodation and student, and the total and
 * currency the visitor was shown. Those two are a confirmation, never a price:
 * the server quotes from the course row, and if its figure differs (the price
 * moved since this page loaded) it answers 409 with the course as it is now.
 * The page then shows the new quote and asks the visitor to confirm again.
 * Accommodation is paid to the school and is shown beside the quote, not in it.
 *
 * Signed out, the primary action is a real link to sign in that returns to this
 * course with the choice in the query and `apply=1`, which reopens the sheet.
 */
export function CourseApply({
  course: courseProp,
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
  const { toast } = useToast();
  const hydrated = useHydrated();
  const isDesktop = useIsDesktop();
  const headingId = useId();
  const idPrefix = useId();
  const applyButton = useRef<HTMLButtonElement>(null);

  // The course as the server last said it was. It starts as the page's own and
  // is replaced by a 409's fresh copy, so the quote on screen follows the price.
  const [fresh, setFresh] = useState<FreshCourse | null>(null);
  const course: CourseSummary = fresh
    ? { ...courseProp, ...fresh }
    : courseProp;

  const [weeksText, setWeeksText] = useState(
    initial.weeks || String(courseProp.minWeeks),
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
  const [weeksRefusals, setWeeksRefusals] = useState(0);
  const [error, setError] = useState<{
    message: string;
    signIn: boolean;
  } | null>(null);
  // Whatever was said about the last attempt is about the choices it was made
  // with: changing one makes it stale, so it goes.
  const onWeeks = (text: string) => {
    setWeeksText(text);
    setError(null);
  };
  const onAccommodation = (id: string) => {
    setAccommodationId(id);
    setError(null);
  };
  const onApplyFor = (id: string) => {
    setApplyFor(id);
    setError(null);
  };

  // Whether the sheet was asked for (the bar's button, or `apply=1` after
  // signing in). It only shows below `lg`, where there is no card, and a
  // request made at a wider width is spent: narrowing the window later must not
  // open a sheet nobody asked for.
  const [sheetRequested, setSheetRequested] = useState(initial.open);
  if (isDesktop && sheetRequested) setSheetRequested(false);
  const sheetOpen = sheetRequested && hydrated && !isDesktop;
  // The sheet's contents stay drawn while it plays its exit, so it does not
  // collapse to its header as it leaves; `onClosed` lets them go.
  const [sheetDrawn, setSheetDrawn] = useState(sheetOpen);
  if (sheetOpen && !sheetDrawn) setSheetDrawn(true);

  // A sheet that opened itself after signing in had no opener to give focus
  // back to, so closing it left focus on the page body, and a keyboard user
  // started again from the top. Put it on the bar's button instead. Asked once
  // the sheet has really closed (`onClosed`): it plays its exit first, and
  // until then focus is still inside it.
  function onSheetClosed() {
    setSheetDrawn(false);
    // Stranded: nothing is focused, or focus is still on a control inside
    // the dialog that has just closed.
    const active = document.activeElement;
    const stranded =
      !active ||
      active === document.body ||
      active.closest("dialog:not([open])") !== null;
    if (stranded) applyButton.current?.focus();
  }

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
  const quotable = isQuotable(course.priceUnit);
  const canApply = viewer !== "other" && !agentWithoutStudents && quotable;
  const signedIn = viewer !== "anonymous";

  const result = quoteForInput(course, weeksText);
  const quote = result.ok ? result.quote : null;
  // The weeks field complains only when the weeks are the problem. A total that
  // cannot be recorded (or a course that cannot be quoted) is not the weeks'
  // fault, and telling the visitor to "enter whole weeks" for 8 would be wrong.
  const weeksError =
    !result.ok &&
    (result.reason === "invalid" || result.reason === "out_of_range")
      ? copy.apply.weeksError(course.minWeeks, course.maxWeeks)
      : undefined;
  // Nothing typed asks for weeks; weeks typed but outside the limits point at
  // the range on the field; a total that cannot be given says so.
  const noQuote: NoQuote =
    !result.ok && result.reason === "unavailable"
      ? "unavailable"
      : weeksText.trim() === ""
        ? "enter_weeks"
        : "choose_in_range";
  const selectedAccommodation =
    accommodations.find((a) => a.id === accommodationId) ?? null;

  const signInHref = loginHref(
    courseApplyReturnPath(schoolSlug, course.slug, {
      weeks: result.ok ? weeksText : "",
      accommodationId,
    }),
  );

  async function onSubmit() {
    if (pending) return;
    if (!quote || quote.weeks === null) {
      // Weeks that cannot be used are reported in the summary, beside the field
      // (D-0058); a total that cannot be given is not the weeks' fault.
      if (noQuote === "unavailable" || !weeksError) {
        setError({
          message:
            noQuote === "unavailable"
              ? copy.quote.unavailable
              : copy.apply.weeksNeedsFix,
          signIn: false,
        });
      } else {
        setWeeksRefusals((n) => n + 1);
      }
      return;
    }

    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/v1/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // The total and currency are what the visitor saw, sent so the server
        // can say the price moved. It never reads them as a price.
        body: JSON.stringify({
          courseId: course.id,
          durationWeeks: quote.weeks,
          // A guide price has no total to confirm; the server stores none.
          ...(quote.indicative
            ? {}
            : {
                expectedTotalMinor: quote.totalMinor,
                expectedCurrency: quote.currency,
              }),
          ...(accommodationId ? { accommodationId } : {}),
          ...(applyFor ? { studentUserId: applyFor } : {}),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        data?: { id: string };
        error?: { code?: unknown; message?: unknown; details?: unknown };
      } | null;
      if (!response.ok || !payload?.data?.id) {
        const details = payload?.error?.details as
          { reason?: unknown; course?: unknown } | undefined;
        // The price moved: show the quote as it is now, and ask again.
        if (
          response.status === 409 &&
          details?.reason === "quote_changed" &&
          isFreshCourse(details.course)
        ) {
          setFresh(details.course);
          router.refresh();
          // A toast cannot be seen or announced from behind the modal sheet
          // (see Toast), and the alert in the sheet already says it there.
          if (!sheetOpen) {
            toast({ message: school.errors.priceChangedToast });
          }
        }
        setError({
          message: applicationErrorMessage(locale, payload?.error),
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
    weeksRefusals,
    onWeeks,
    accommodationId,
    onAccommodation,
    applyFor,
    onApplyFor,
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
        // Disabled until scripts are live: a button that looks pressable and
        // does nothing is worse than one that says it is not ready yet.
        <Button
          onClick={onSubmit}
          loading={pending}
          disabled={!hydrated}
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
    ) : !quotable ? (
      <p className="bg-surface-sunken text-ink rounded-control mt-5 p-3 text-sm">
        {copy.quote.unavailable}
      </p>
    ) : null;

  return (
    <>
      {/* The card sits beside the page from `lg`, sticky, and scrolls inside:
          on a short screen it is taller than the room under the header, and a
          pinned card taller than the screen hides its own button. Below `lg`
          the bar and sheet take over, so the card is not drawn; the one
          exception is the explanation a viewer who cannot apply is owed. */}
      <div className={cn("lg:self-start", canApply && "hidden lg:block")}>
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
                  noQuote={noQuote}
                  showNote={Boolean(course.description?.trim())}
                />
              </div>
              <ApplicantOnlyNotice
                note={course.priceNote}
                locale={locale}
                className="mt-5"
              />
              <div className="mt-5">{actions}</div>
              <p className="text-ink-muted mt-3 text-sm">
                {school.apply.priceLocked}
              </p>
            </>
          ) : (
            <>
              {/* No apply card to carry the note, so it sits here from lg (the
                  header copy yields at lg; on a phone the header shows it). */}
              {course.description?.trim() && (
                <PriceNote
                  note={course.priceNote}
                  locale={locale}
                  className="mt-3 hidden lg:block"
                />
              )}
              {explanation}
            </>
          )}
        </section>
      </div>

      {/* The bar's button opens the sheet, which needs a script, so it is drawn
          only once the page is live; before that a signed-out visitor gets the
          one thing that works without one, a link to sign in. A signed-in
          visitor has nothing to press until then, so no bar at all (the bar
          and the room it reserves arrive a beat after the page: accepted). */}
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
                  ? barParts(
                      copy.apply.barTotal(
                        formatMoney(quote.totalMinor, quote.currency, locale),
                        quote.weeks !== null
                          ? copy.apply.weeksLabel(quote.weeks)
                          : null,
                      ),
                    )
                  : copy.apply.barNoQuote}
              </p>
              {hydrated ? (
                <button
                  ref={applyButton}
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
            onClosed={onSheetClosed}
            title={copy.apply.sheetTitle}
            description={isolate(course.name)}
            locale={locale}
            footer={
              sheetDrawn ? (
                // The total sits with the button, in view, so tapping a length
                // visibly changes something: in the body it was scrolled out of
                // sight on a phone.
                <div className="space-y-3">
                  <QuoteTotal
                    course={course}
                    quote={quote}
                    locale={locale}
                    noQuote={noQuote}
                  />
                  <ApplicantOnlyNotice
                    note={course.priceNote}
                    locale={locale}
                  />
                  {actions}
                </div>
              ) : undefined
            }
          >
            {sheetDrawn && (
              <div dir={direction(locale)} lang={locale} className="space-y-5">
                <Fields idPrefix={`${idPrefix}-sheet`} {...fieldProps} />
                <div className="border-line border-t pt-5">
                  <QuoteSummary
                    course={course}
                    quote={quote}
                    accommodation={selectedAccommodation}
                    locale={locale}
                    noQuote={noQuote}
                    showTotal={false}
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
