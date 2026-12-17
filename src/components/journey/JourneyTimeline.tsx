"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ApplicantOnlyNotice } from "@/components/discovery/ApplicantOnly";
import { isIsoDate } from "@/components/discovery/requirements";
import { Button, buttonClassName } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import type {
  ApplicationDetail,
  JourneyStep,
} from "@/server/services/application.service";
import type {
  JourneyStage,
  JourneyStepStatus,
  UserRole,
} from "@/server/domain/enums";

import { FlightBookingDemo } from "./FlightBookingDemo";
import type { Locale } from "@/lib/locale";

import { JOURNEY_COPY, type JourneyCopy } from "./journey-copy";
import {
  currentJourneyStage,
  railStates,
  type RailState,
} from "./journey-progress";
import {
  EARLIER_STEP_LABEL,
  STAGE_DESCRIPTION,
  STAGE_LABEL,
  STEP_STATUS_LABEL,
} from "./journey-labels";

/**
 * The locale and its copy, for the stage components below. A context rather
 * than a prop because it would otherwise thread through every one of them.
 */
const JourneyLocale = createContext<{
  locale: Locale;
  copy: JourneyCopy;
  /** The last failed change's message, for a dialog that is showing. */
  error: string | null;
}>({
  locale: "en",
  copy: JOURNEY_COPY.en,
  error: null,
});

function useJourney() {
  return useContext(JourneyLocale);
}
import { cn } from "@/lib/cn";
import {
  APPLICANT_STAGES,
  applicantStageIsOpen,
} from "@/server/domain/application-status";

export interface JourneyTimelineProps {
  application: ApplicationDetail;
  /** The role of the person looking at this page — a school sees the school's own actions, everyone else sees the applicant's. */
  viewerRole: UserRole;
  locale?: Locale;
}

/** Stages the applicant completes; a school only reads them. */
const APPLICANT_STAGES_SET: ReadonlySet<JourneyStage> = new Set(
  APPLICANT_STAGES,
);

/**
 * The nine-stage journey attached to one application.
 *
 * Every mutation goes through the same two endpoints — a status transition
 * or a journey-step update — and every response replaces the whole
 * application from the server rather than being patched in locally. An
 * optimistic local edit here would drift from the audit trail the server
 * keeps in `application_status_events`, and that trail is the thing a family
 * relies on months later.
 */
export function JourneyTimeline({
  application,
  viewerRole,
  locale = "en",
}: JourneyTimelineProps) {
  const copy = JOURNEY_COPY[locale];
  const router = useRouter();
  const { toast } = useToast();
  // A confirmation raised while a modal dialog is open would sit in an inert
  // region and may not be announced (see Toast). Withdrawing is confirmed in a
  // dialog that stays open until the refresh removes it, so its toast waits
  // here until the dialog is gone.
  const pendingToast = useRef<string | null>(null);
  const [pendingStage, setPendingStage] = useState<JourneyStage | null>(null);
  const [error, setError] = useState<string | null>(null);

  // One change at a time. A ref, not the state, because a fast double
  // click lands both calls before React re-renders the disabled button, and
  // these changes (withdraw, reject, accept) cannot be undone.
  const inFlight = useRef(false);

  /** Resolves true when the server accepted the change, false when it did not. */
  async function transition(
    status: string,
    stage: JourneyStage,
  ): Promise<boolean> {
    if (inFlight.current) return false;
    inFlight.current = true;
    // The stage whose card asked, so ITS buttons show the pending state. It
    // used to be "application" for every transition, which left the offer
    // card's buttons enabled mid-request (found in review).
    setPendingStage(stage);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/applications/${application.id}/transition`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(payload?.error?.message ?? copy.changeFailed);
        return false;
      }
      router.refresh();
      // The two changes a person makes on purpose and cannot take back get a
      // confirmation that outlives the button they pressed. (The others, a
      // school's review steps, are visible in the rail itself.)
      if (status === "submitted") {
        toast({ message: copy.submittedToast, tone: "success" });
      } else if (status === "withdrawn") {
        pendingToast.current = copy.withdrawnToast;
      }
      return true;
    } catch {
      // A dropped connection used to surface as an unhandled rejection
      // with the button stuck; now it says what happened.
      setError(copy.networkError);
      return false;
    } finally {
      inFlight.current = false;
      setPendingStage(null);
    }
  }

  async function setStep(
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPendingStage(stage);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/applications/${application.id}/journey/${stage}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status, ...(note ? { note } : {}) }),
        },
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(payload?.error?.message ?? copy.changeFailed);
        return;
      }
      router.refresh();
    } catch {
      // A dropped connection used to surface as an unhandled rejection
      // with the button stuck; now it says what happened.
      setError(copy.networkError);
    } finally {
      inFlight.current = false;
      setPendingStage(null);
    }
  }

  // Raised once the status has changed on the page and no dialog is open: the
  // refresh that changes it also removes the confirm dialog, and its close runs
  // before this effect does. If a dialog is somehow still up it asks again
  // every 100 ms, for up to five seconds, rather than being lost.
  const status = application.status;
  useEffect(() => {
    if (pendingToast.current === null) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const raise = () => {
      const message = pendingToast.current;
      if (message === null) return;
      if (document.querySelector("dialog[open]") && tries < 50) {
        tries += 1;
        timer = setTimeout(raise, 100);
        return;
      }
      pendingToast.current = null;
      toast({ message, tone: "success" });
    };
    raise();
    return () => clearTimeout(timer);
  }, [status, toast]);

  const current = currentJourneyStage(application);
  const states = railStates(application);

  return (
    <JourneyLocale.Provider value={{ locale, copy, error }}>
      {error && (
        <p
          role="alert"
          className="border-danger bg-danger-subtle text-ink rounded-control mb-4 flex items-start gap-2 border px-3 py-2 text-sm"
        >
          <Icon
            name="alert-triangle"
            size={18}
            className="text-danger mt-0.5"
          />
          <span>{error}</span>
        </p>
      )}

      {/* The nine steps as a numbered rail: a marker and a hairline down the
          logical start edge, one card per step. The current step carries the
          accent and `aria-current="step"`; a finished step shows a tick, and
          says "Complete" in words for a screen reader. */}
      <ol>
        {application.journey.map((step, index) => {
          const isLast = index === application.journey.length - 1;
          const isCurrent = step.stage === current;
          return (
            <li
              key={step.stage}
              aria-current={isCurrent ? "step" : undefined}
              className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-4"
            >
              <div
                aria-hidden="true"
                className="flex flex-col items-center pt-3.5 sm:pt-[1.125rem]"
              >
                <StepMarker state={states[index]} />
                {!isLast && (
                  <span
                    className={cn(
                      "mt-1 w-px flex-1",
                      step.status === "complete" ? "bg-ink" : "bg-line-strong",
                    )}
                  />
                )}
              </div>
              <div className={cn("min-w-0", !isLast && "pb-6")}>
                <StageCard
                  application={application}
                  step={step}
                  number={String(index + 1).padStart(2, "0")}
                  current={isCurrent}
                  state={states[index]}
                  viewerRole={viewerRole}
                  pending={pendingStage === step.stage}
                  onTransition={(status) => transition(status, step.stage)}
                  onSetStep={setStep}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </JourneyLocale.Provider>
  );
}

/**
 * The round marker on the rail. Decorative: the card says the state in words.
 * Each state has its own shape, so a step under way and one not started are
 * not the same empty ring: a tick on ink is done, an accent ring with a dot is
 * the current step, an ink ring with a dot is a step passed on but not marked
 * done, a half-filled accent ring is a later step already under way, and a
 * plain ring is not started.
 */
function StepMarker({ state }: { state: RailState }) {
  const base = "flex size-7 shrink-0 items-center justify-center rounded-full";
  switch (state) {
    case "complete":
      return (
        <span className={cn(base, "bg-ink text-paper")}>
          <Icon name="check" size={16} />
        </span>
      );
    case "blocked":
      return (
        <span
          className={cn(
            base,
            "border-danger bg-danger-subtle text-danger border-2",
          )}
        >
          <Icon name="alert-triangle" size={14} />
        </span>
      );
    case "current":
      return (
        <span className={cn(base, "border-accent bg-surface border-2")}>
          <span className="bg-accent size-2.5 rounded-full" />
        </span>
      );
    case "earlier":
      return (
        <span className={cn(base, "border-ink bg-surface border-2")}>
          <span className="bg-ink size-2 rounded-full" />
        </span>
      );
    case "under_way":
      return (
        <span className={cn(base, "border-accent bg-surface border-2")}>
          <span className="bg-accent size-2.5 rounded-full opacity-40" />
        </span>
      );
    case "upcoming":
      return (
        <span className={cn(base, "border-line-strong bg-surface border")} />
      );
  }
}

/** The words for a step's state, shown only where the marker is not enough. */
function StateLabel({
  status,
  state,
}: {
  status: JourneyStepStatus;
  state: RailState;
}) {
  const { locale } = useJourney();
  // A finished step is a tick on the rail; the words are for a screen reader.
  if (state === "complete") {
    return <VisuallyHidden>{STEP_STATUS_LABEL[locale][status]}</VisuallyHidden>;
  }
  const text =
    state === "earlier"
      ? EARLIER_STEP_LABEL[locale]
      : STEP_STATUS_LABEL[locale][status];
  return (
    <span
      className={cn(
        "text-eyebrow font-semibold",
        state === "blocked"
          ? "text-danger"
          : state === "current"
            ? "text-accent"
            : "text-ink-muted",
      )}
    >
      {text}
    </span>
  );
}

function StageCard({
  application,
  step,
  number,
  current,
  state,
  viewerRole,
  pending,
  onTransition,
  onSetStep,
}: {
  application: ApplicationDetail;
  step: JourneyStep;
  /** "01" to "09": a label on the card, not a count a script reads. */
  number: string;
  current: boolean;
  state: RailState;
  viewerRole: UserRole;
  pending: boolean;
  onTransition: (status: string) => Promise<boolean>;
  onSetStep: (
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ) => Promise<void>;
}) {
  const { locale } = useJourney();
  return (
    <div
      className={cn(
        "bg-surface rounded-card border p-4 sm:p-5",
        step.status === "blocked"
          ? "border-danger"
          : current
            ? "border-accent"
            : "border-line",
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 items-baseline gap-3">
          <span
            aria-hidden="true"
            className="text-ink-muted text-sm font-medium tabular-nums"
          >
            {number}
          </span>
          <h3 className="text-ink text-lg font-semibold">
            {STAGE_LABEL[locale][step.stage]}
          </h3>
        </div>
        <StateLabel status={step.status} state={state} />
      </div>
      <p className="text-ink-muted mt-1 text-sm">
        {STAGE_DESCRIPTION[locale][step.stage]}
      </p>

      {step.note && (
        <p className="border-line text-ink mt-3 border-t pt-3 text-sm wrap-anywhere">
          {/* Notes are stored as written (often English); isolated so
              their punctuation stays put in an Arabic page. */}
          <bdi>{step.note}</bdi>
        </p>
      )}

      <div className="mt-4">
        <StageBody
          application={application}
          step={step}
          viewerRole={viewerRole}
          pending={pending}
          onTransition={onTransition}
          onSetStep={onSetStep}
        />
      </div>
    </div>
  );
}

/** A finished stage's one line: a tick and the words, in the success colour. */
function DoneNote({ children }: { children: ReactNode }) {
  return (
    <p className="text-success flex items-center gap-2 text-sm font-medium">
      <Icon name="check" size={16} />
      <span>{children}</span>
    </p>
  );
}

function StageBody({
  application,
  step,
  viewerRole,
  pending,
  onTransition,
  onSetStep,
}: {
  application: ApplicationDetail;
  step: JourneyStep;
  viewerRole: UserRole;
  pending: boolean;
  onTransition: (status: string) => Promise<boolean>;
  onSetStep: (
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ) => Promise<void>;
}) {
  // From the visa onwards, every stage is the applicant's own record of their
  // preparations, and the server refuses a school setting one (the journey
  // step endpoint requires "update" access, which schools do not have). So a
  // school sees where the applicant has got to, not the applicant's buttons
  // (which once included "book" a flight and "Mark as studying").
  const { copy, locale } = useJourney();
  if (viewerRole === "school" && APPLICANT_STAGES_SET.has(step.stage)) {
    return <p className="text-ink-muted text-sm">{copy.schoolReadOnly}</p>;
  }

  // Visa, accommodation, flight and the rest are records the applicant keeps
  // once an application is with the school. On a draft they are not open yet,
  // and the flight stage is a simulation: showing it beside the Submit button
  // made a practice screen look like part of applying (IMP-031).
  if (application.status === "draft" && APPLICANT_STAGES_SET.has(step.stage)) {
    return <p className="text-ink-muted text-sm">{copy.afterSubmit}</p>;
  }

  // A withdrawn, cancelled or rejected application takes no more records
  // (the server refuses them too), so no button is offered.
  if (
    (application.status === "withdrawn" ||
      application.status === "cancelled" ||
      application.status === "rejected") &&
    APPLICANT_STAGES_SET.has(step.stage)
  ) {
    return <p className="text-ink-muted text-sm">{copy.ended}</p>;
  }

  // Visa, flight, arrival and the rest open once the offer is accepted (the
  // server refuses them earlier too). The school's own read-only note, above,
  // still shows to a school; this is the applicant's.
  if (
    APPLICANT_STAGES_SET.has(step.stage) &&
    !applicantStageIsOpen(application.status)
  ) {
    return <p className="text-ink-muted text-sm">{copy.afterOffer}</p>;
  }

  switch (step.stage) {
    case "discovery":
      // Already behind them by the time an application exists — nothing to do.
      return null;

    case "application":
      if (viewerRole === "school") {
        return (
          <SchoolApplicationActions
            status={application.status}
            pending={pending}
            onTransition={onTransition}
          />
        );
      }
      if (application.status === "draft") {
        return (
          <div className="space-y-3">
            {/* An applicant-only course says so before Submit (Q4). */}
            <ApplicantOnlyNotice
              note={application.course.priceNote}
              locale={locale}
            />
            <Button
              disabled={pending}
              onClick={() => onTransition("submitted")}
            >
              {pending ? copy.submitting : copy.submitApplication}
            </Button>
          </div>
        );
      }
      if (
        ["submitted", "under_review", "awaiting_documents"].includes(
          application.status,
        )
      ) {
        return (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-ink-muted text-sm">
              {copy.withSchool(application.school.name)}
            </p>
            <ConfirmAction
              label={copy.withdraw}
              question={copy.confirmWithdraw}
              pending={pending}
              onConfirm={() => onTransition("withdrawn")}
            />
          </div>
        );
      }
      return null;

    case "acceptance":
      if (viewerRole === "school") {
        return (
          <SchoolAcceptanceActions
            status={application.status}
            pending={pending}
            onTransition={onTransition}
          />
        );
      }
      if (application.status === "offer_issued") {
        return (
          <Button
            disabled={pending}
            onClick={() => onTransition("offer_accepted")}
          >
            {pending ? copy.saving : copy.acceptOffer}
          </Button>
        );
      }
      if (application.status === "conditional_offer") {
        return (
          <p className="text-ink-muted text-sm">{copy.conditionalOfferNote}</p>
        );
      }
      if (
        ["offer_accepted", "payment_pending", "confirmed", "enrolled"].includes(
          application.status,
        )
      ) {
        return <DoneNote>{copy.offerAccepted}</DoneNote>;
      }
      return <p className="text-ink-muted text-sm">{copy.waitingOnSchool}</p>;

    case "visa":
      return <VisaStage step={step} pending={pending} onSetStep={onSetStep} />;

    case "accommodation":
      return (
        <AccommodationStage
          application={application}
          step={step}
          pending={pending}
          onSetStep={onSetStep}
        />
      );

    case "flight":
      if (step.status === "complete") {
        return <DoneNote>{copy.flightRecorded}</DoneNote>;
      }
      return (
        <FlightBookingDemo
          destinationCity={application.city.nameEn}
          destinationCityLocal={
            (locale === "ar" ? application.city.nameAr : null) ??
            application.city.nameEn
          }
          intendedStartDate={application.intendedStartDate}
          locale={locale}
          pending={pending}
          onConfirm={(summary) => onSetStep("flight", "complete", summary)}
        />
      );

    case "pre_departure":
      return (
        <PreDepartureStage
          step={step}
          pending={pending}
          onSetStep={onSetStep}
        />
      );

    case "arrival":
      return (
        <ArrivalStage step={step} pending={pending} onSetStep={onSetStep} />
      );

    case "study": {
      if (step.status === "complete") {
        return <DoneNote>{copy.studyDone}</DoneNote>;
      }
      const arrived =
        application.journey.find((s) => s.stage === "arrival")?.status ===
        "complete";
      if (!arrived) {
        return <p className="text-ink-muted text-sm">{copy.studyLocked}</p>;
      }
      return (
        <Button
          disabled={pending}
          onClick={() => onSetStep("study", "complete")}
        >
          {pending ? copy.saving : copy.markStudying}
        </Button>
      );
    }

    default:
      return null;
  }
}

/**
 * A school's own actions while an application is being reviewed.
 *
 * Every button here maps to one transition the domain state machine already
 * permits a `school` actor to drive (`checkTransition` in
 * `application-status.ts`) — this just gives that permission a button. A
 * transition the server would refuse never gets a button in the first place,
 * so the only way to see "Your role cannot move..." is a stale page.
 */
function SchoolApplicationActions({
  status,
  pending,
  onTransition,
}: {
  status: ApplicationDetail["status"];
  pending: boolean;
  onTransition: (status: string) => Promise<boolean>;
}) {
  const { copy } = useJourney();
  if (status === "submitted") {
    return (
      <Button disabled={pending} onClick={() => onTransition("under_review")}>
        {pending ? copy.saving : copy.startReview}
      </Button>
    );
  }

  if (status === "under_review" || status === "awaiting_documents") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        {status === "under_review" ? (
          <Button
            disabled={pending}
            onClick={() => onTransition("awaiting_documents")}
          >
            {pending ? copy.saving : copy.requestDocuments}
          </Button>
        ) : (
          <Button
            disabled={pending}
            onClick={() => onTransition("under_review")}
          >
            {pending ? copy.saving : copy.documentsReceived}
          </Button>
        )}
        {status === "under_review" && (
          <>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => onTransition("conditional_offer")}
            >
              {copy.makeConditionalOffer}
            </Button>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => onTransition("offer_issued")}
            >
              {copy.issueOffer}
            </Button>
          </>
        )}
        <ConfirmAction
          label={copy.rejectApplication}
          question={copy.confirmReject}
          pending={pending}
          onConfirm={() => onTransition("rejected")}
        />
      </div>
    );
  }

  return null;
}

/** A school's actions once an application has an offer decision pending. */
function SchoolAcceptanceActions({
  status,
  pending,
  onTransition,
}: {
  status: ApplicationDetail["status"];
  pending: boolean;
  onTransition: (status: string) => Promise<boolean>;
}) {
  const { copy } = useJourney();
  switch (status) {
    case "conditional_offer":
      return (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={pending}
            onClick={() => onTransition("offer_issued")}
          >
            {pending ? copy.saving : copy.issueOffer}
          </Button>
          <ConfirmAction
            label={copy.rejectApplication}
            question={copy.confirmReject}
            pending={pending}
            onConfirm={() => onTransition("rejected")}
          />
        </div>
      );

    case "offer_issued":
      return (
        <div className="space-y-2">
          <p className="text-ink-muted text-sm">{copy.offerSent}</p>
          <ConfirmAction
            label={copy.rescindOffer}
            question={copy.confirmRescind}
            pending={pending}
            onConfirm={() => onTransition("rejected")}
          />
        </div>
      );

    case "offer_accepted":
      return (
        <Button
          disabled={pending}
          onClick={() => onTransition("payment_pending")}
        >
          {pending ? copy.saving : copy.moveToPayment}
        </Button>
      );

    case "payment_pending":
      return (
        <Button disabled={pending} onClick={() => onTransition("confirmed")}>
          {pending ? copy.saving : copy.confirmPayment}
        </Button>
      );

    case "confirmed":
      return (
        <Button disabled={pending} onClick={() => onTransition("enrolled")}>
          {pending ? copy.saving : copy.markEnrolled}
        </Button>
      );

    case "enrolled":
      return <DoneNote>{copy.enrolled}</DoneNote>;

    default:
      return <p className="text-ink-muted text-sm">{copy.noDecisionYet}</p>;
  }
}

function VisaStage({
  step,
  pending,
  onSetStep,
}: {
  step: JourneyStep;
  pending: boolean;
  onSetStep: (
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ) => Promise<void>;
}) {
  const { copy } = useJourney();
  const [date, setDate] = useState("");
  const [touched, setTouched] = useState(false);
  // Say what is wrong once the entry looks finished (10 characters) or the
  // field is left: not on the first keystroke.
  const dateError =
    date !== "" && !isIsoDate(date) && (touched || date.length >= 10)
      ? copy.visaDateInvalid
      : undefined;

  if (step.status === "complete") {
    return <DoneNote>{copy.recorded}</DoneNote>;
  }

  return (
    <div className="space-y-3">
      <p className="text-ink-muted text-sm">{copy.visaGuidance}</p>
      {/* A text field with a fixed format, not type="date": the native control
          shows the BROWSER's mm/dd/yyyy even on an Arabic page (Q10). */}
      <Input
        id="visa-date"
        type="text"
        inputMode="numeric"
        dir="ltr"
        placeholder="YYYY-MM-DD"
        // 12, not 10: a pasted " 2027-01-05 " is trimmed, never cut short.
        maxLength={12}
        autoComplete="off"
        label={copy.visaDateLabel}
        hint={copy.visaDateHint}
        error={dateError}
        value={date}
        onBlur={() => setTouched(true)}
        onChange={(event) => setDate(event.target.value.trim())}
        wrapperClassName="sm:max-w-xs"
      />
      <Button
        disabled={pending || !isIsoDate(date)}
        onClick={() =>
          onSetStep(
            "visa",
            "complete",
            `Visa appointment recorded for ${date}.`,
          )
        }
      >
        {pending ? copy.saving : copy.recordAppointment}
      </Button>
    </div>
  );
}

function AccommodationStage({
  application,
  step,
  pending,
  onSetStep,
}: {
  application: ApplicationDetail;
  step: JourneyStep;
  pending: boolean;
  onSetStep: (
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ) => Promise<void>;
}) {
  const { copy } = useJourney();
  if (step.status === "complete") {
    return <DoneNote>{copy.accommodationConfirmed}</DoneNote>;
  }

  if (!application.accommodation) {
    return <p className="text-ink-muted text-sm">{copy.noAccommodation}</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-ink text-sm wrap-anywhere">
        <bdi>{application.accommodation.name}</bdi>
      </p>
      <Button
        disabled={pending}
        onClick={() => onSetStep("accommodation", "complete")}
      >
        {pending ? copy.saving : copy.confirmAccommodation}
      </Button>
    </div>
  );
}

function PreDepartureStage({
  step,
  pending,
  onSetStep,
}: {
  step: JourneyStep;
  pending: boolean;
  onSetStep: (
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ) => Promise<void>;
}) {
  const { copy } = useJourney();
  // Indexes, not the item text, so switching language keeps what is ticked.
  const [checked, setChecked] = useState<Set<number>>(new Set());

  if (step.status === "complete") {
    return <DoneNote>{copy.allSet}</DoneNote>;
  }

  const allChecked = checked.size === copy.checklist.length;

  return (
    <div className="space-y-3">
      <ul>
        {copy.checklist.map((item, index) => (
          <li key={index}>
            <Checkbox
              label={item}
              checked={checked.has(index)}
              onChange={(event) => {
                const next = new Set(checked);
                if (event.target.checked) next.add(index);
                else next.delete(index);
                setChecked(next);
              }}
            />
          </li>
        ))}
      </ul>
      <Button
        disabled={pending || !allChecked}
        onClick={() => onSetStep("pre_departure", "complete")}
      >
        {pending ? copy.saving : copy.everythingReady}
      </Button>
    </div>
  );
}

function ArrivalStage({
  step,
  pending,
  onSetStep,
}: {
  step: JourneyStep;
  pending: boolean;
  onSetStep: (
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ) => Promise<void>;
}) {
  const { copy } = useJourney();
  const [note, setNote] = useState("");

  if (step.status === "complete") {
    return <DoneNote>{copy.arrivalConfirmed}</DoneNote>;
  }

  return (
    <div className="space-y-3">
      <Input
        id="arrival-note"
        label={copy.arrivalNoteLabel}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder={copy.arrivalNotePlaceholder}
      />
      <Button
        disabled={pending}
        onClick={() => onSetStep("arrival", "complete", note || undefined)}
      >
        {pending ? copy.saving : copy.confirmArrived}
      </Button>
    </div>
  );
}

/**
 * The button look for the destructive answer in a confirm dialog. Danger text
 * on the surface and on its own tint are measured pairs; the hairline border
 * keeps it a button when the tint is off. (Button has no danger variant, and
 * `cn` does not resolve conflicts, so overriding its colours would be a coin
 * toss.)
 */
const DANGER_BUTTON_CLASS =
  "rounded-control inline-flex h-11 items-center justify-center border border-danger bg-surface px-5 text-sm font-medium text-danger hover:bg-danger-subtle disabled:opacity-60";

/**
 * A destructive, final action behind a confirm dialog.
 *
 * Withdrawing, rejecting and rescinding cannot be undone by the person who
 * did it (the state machine has no way back), so one stray tap must not be
 * enough. The first click asks, in a modal Dialog; the second does it. Focus
 * lands on the SAFE choice, so pressing Enter twice (open, then confirm)
 * cannot withdraw or reject without the person reading the question (found in
 * review). Escape, the close button and "No" all return focus to the button
 * that opened it (the dialog hook does that). The dialog is mounted only while
 * it is asking, so its question is not in the page the rest of the time.
 *
 * It stays open while the request runs, and shows the server's refusal inside
 * itself if there is one: an error drawn on the page would be behind the
 * modal. When the change is accepted the page is refreshed and this unmounts.
 */
function ConfirmAction({
  label,
  question,
  pending,
  onConfirm,
}: {
  label: string;
  question: string;
  pending: boolean;
  onConfirm: () => Promise<boolean>;
}) {
  const { copy, locale, error } = useJourney();
  const [asking, setAsking] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);

  // The Dialog's own effect calls showModal() first (a child's effects run
  // before its parent's), which would focus the close button; this then moves
  // focus to the safe choice.
  useEffect(() => {
    if (asking) keep.current?.focus();
  }, [asking]);

  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setAccepted(false);
          setAsking(true);
        }}
        className="text-danger inline-flex min-h-9 items-center text-sm underline decoration-1 underline-offset-4 hover:decoration-2 disabled:opacity-60 pointer-coarse:min-h-11"
      >
        {label}
      </button>
      {asking && (
        <Dialog
          open
          onClose={() => setAsking(false)}
          title={label}
          description={question}
          locale={locale}
        >
          {error && !accepted && (
            <p
              role="alert"
              className="border-danger bg-danger-subtle text-ink rounded-control mb-4 flex items-start gap-2 border px-3 py-2 text-sm"
            >
              <Icon
                name="alert-triangle"
                size={18}
                className="text-danger mt-0.5"
              />
              <span>{error}</span>
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <button
              ref={keep}
              type="button"
              disabled={pending || accepted}
              onClick={() => setAsking(false)}
              className={buttonClassName("secondary")}
            >
              {copy.confirmNo}
            </button>
            <button
              type="button"
              disabled={pending || accepted}
              onClick={async () => {
                if (await onConfirm()) setAccepted(true);
              }}
              className={DANGER_BUTTON_CLASS}
            >
              {copy.confirmYes}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
