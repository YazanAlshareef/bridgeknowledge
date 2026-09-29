"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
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
  STAGE_DESCRIPTION,
  STAGE_LABEL,
  STEP_STATUS_LABEL,
} from "./journey-labels";

/**
 * The locale and its copy, for the stage components below. A context rather
 * than a prop because it would otherwise thread through every one of them.
 */
const JourneyLocale = createContext<{ locale: Locale; copy: JourneyCopy }>({
  locale: "en",
  copy: JOURNEY_COPY.en,
});

function useJourney() {
  return useContext(JourneyLocale);
}
import { FIELD_BASE_CLASS, FIELD_CLASS } from "@/components/ui/field";
import { cn } from "@/lib/cn";

export interface JourneyTimelineProps {
  application: ApplicationDetail;
  /** The role of the person looking at this page — a school sees the school's own actions, everyone else sees the applicant's. */
  viewerRole: UserRole;
  locale?: Locale;
}

const DOT_CLASS: Record<JourneyStepStatus, string> = {
  complete: "bg-success",
  in_progress: "bg-primary",
  blocked: "bg-danger",
  not_started: "bg-border-subtle",
  not_applicable: "bg-border-subtle",
};

/** Stages the applicant completes; a school only reads them. */
const APPLICANT_STAGES: ReadonlySet<JourneyStage> = new Set([
  "visa",
  "accommodation",
  "flight",
  "pre_departure",
  "arrival",
  "study",
]);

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
  const [pendingStage, setPendingStage] = useState<JourneyStage | null>(null);
  const [error, setError] = useState<string | null>(null);

  // One change at a time. A ref, not the state, because a fast double
  // click lands both calls before React re-renders the disabled button, and
  // these changes (withdraw, reject, accept) cannot be undone.
  const inFlight = useRef(false);

  async function transition(status: string, stage: JourneyStage) {
    if (inFlight.current) return;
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

  return (
    <JourneyLocale.Provider value={{ locale, copy }}>
      {error && (
        <p
          role="alert"
          className="rounded-token border-danger/30 bg-danger/10 text-danger mb-4 border px-3 py-2 text-sm"
        >
          {error}
        </p>
      )}

      <ol className="border-border-subtle space-y-6 border-s ps-6">
        {application.journey.map((step) => (
          <li key={step.stage} className="relative">
            <span
              aria-hidden="true"
              className={`rounded-token absolute -start-[1.65rem] mt-1.5 h-3 w-3 ${DOT_CLASS[step.status]}`}
            />
            <StageCard
              application={application}
              step={step}
              viewerRole={viewerRole}
              pending={pendingStage === step.stage}
              onTransition={(status) => transition(status, step.stage)}
              onSetStep={setStep}
            />
          </li>
        ))}
      </ol>
    </JourneyLocale.Provider>
  );
}

function StageCard({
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
  onTransition: (status: string) => Promise<void>;
  onSetStep: (
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ) => Promise<void>;
}) {
  const { locale } = useJourney();
  return (
    <div className="border-border-subtle bg-surface-raised rounded-token-lg border p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-ink font-semibold">
          {STAGE_LABEL[locale][step.stage]}
        </h3>
        <span className="text-ink-muted text-xs font-medium tracking-wide uppercase">
          {STEP_STATUS_LABEL[locale][step.status]}
        </span>
      </div>
      <p className="text-ink-muted mt-1 text-sm">
        {STAGE_DESCRIPTION[locale][step.stage]}
      </p>

      {step.note && (
        <p className="border-border-subtle text-ink mt-3 border-t pt-3 text-sm">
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
  onTransition: (status: string) => Promise<void>;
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
  if (viewerRole === "school" && APPLICANT_STAGES.has(step.stage)) {
    return <p className="text-ink-muted text-sm">{copy.schoolReadOnly}</p>;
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
          <Button disabled={pending} onClick={() => onTransition("submitted")}>
            {pending ? copy.submitting : copy.submitApplication}
          </Button>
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
        return (
          <p className="text-success text-sm font-medium">
            {copy.offerAccepted}
          </p>
        );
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
        return (
          <p className="text-success text-sm font-medium">
            {copy.flightRecorded}
          </p>
        );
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
        return (
          <p className="text-success text-sm font-medium">{copy.studyDone}</p>
        );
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
  onTransition: (status: string) => Promise<void>;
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
            <button
              type="button"
              disabled={pending}
              onClick={() => onTransition("conditional_offer")}
              className="text-primary text-sm hover:underline disabled:opacity-60"
            >
              {copy.makeConditionalOffer}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => onTransition("offer_issued")}
              className="text-primary text-sm hover:underline disabled:opacity-60"
            >
              {copy.issueOffer}
            </button>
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
  onTransition: (status: string) => Promise<void>;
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
      return (
        <p className="text-success text-sm font-medium">{copy.enrolled}</p>
      );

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

  if (step.status === "complete") {
    return <p className="text-success text-sm font-medium">{copy.recorded}</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-ink-muted text-sm">{copy.visaGuidance}</p>
      <div>
        <label
          htmlFor="visa-date"
          className="text-ink mb-1 block text-sm font-medium"
        >
          {copy.visaDateLabel}
        </label>
        <input
          id="visa-date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className={cn(FIELD_BASE_CLASS, "px-3 py-2")}
        />
      </div>
      <Button
        disabled={pending || !date}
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
    return (
      <p className="text-success text-sm font-medium">
        {copy.accommodationConfirmed}
      </p>
    );
  }

  if (!application.accommodation) {
    return <p className="text-ink-muted text-sm">{copy.noAccommodation}</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-ink text-sm">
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
    return <p className="text-success text-sm font-medium">{copy.allSet}</p>;
  }

  const allChecked = checked.size === copy.checklist.length;

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {copy.checklist.map((item, index) => (
          <li key={index}>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={checked.has(index)}
                onChange={(event) => {
                  const next = new Set(checked);
                  if (event.target.checked) next.add(index);
                  else next.delete(index);
                  setChecked(next);
                }}
                className="accent-primary mt-0.5"
              />
              <span className="text-ink">{item}</span>
            </label>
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
    return (
      <p className="text-success text-sm font-medium">
        {copy.arrivalConfirmed}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <label
          htmlFor="arrival-note"
          className="text-ink mb-1 block text-sm font-medium"
        >
          {copy.arrivalNoteLabel}
        </label>
        <input
          id="arrival-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={copy.arrivalNotePlaceholder}
          className={FIELD_CLASS}
        />
      </div>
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
 * A destructive, final action behind a second click.
 *
 * Withdrawing, rejecting and rescinding cannot be undone by the person who
 * did it (the state machine has no way back), so one stray tap must not be
 * enough. The first click asks; the second does it. No modal: the question
 * appears in place, keyboard focus moves to the confirming button, and
 * Cancel restores the original link.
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
  onConfirm: () => void;
}) {
  const { copy } = useJourney();
  const [asking, setAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  // Back from the question, focus returns to the button that opened it,
  // rather than being dropped on the page.
  useEffect(() => {
    if (wasAsking.current && !asking) trigger.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  if (!asking) {
    return (
      <button
        ref={trigger}
        type="button"
        disabled={pending}
        onClick={() => setAsking(true)}
        className="text-danger text-sm hover:underline disabled:opacity-60"
      >
        {label}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="border-danger/30 bg-danger/10 rounded-token flex flex-wrap items-center gap-3 border px-3 py-2"
    >
      <p className="text-ink text-sm">{question}</p>
      <button
        type="button"
        disabled={pending}
        onClick={onConfirm}
        className="text-danger text-sm font-semibold hover:underline disabled:opacity-60"
      >
        {copy.confirmYes}
      </button>
      {/* Focus lands on the SAFE choice. On the destructive one, pressing
          Enter twice (open, then confirm) would withdraw or reject without
          the person ever reading the question (found in review). */}
      <button
        type="button"
        autoFocus
        disabled={pending}
        onClick={() => setAsking(false)}
        className="text-ink-muted text-sm hover:underline"
      >
        {copy.confirmNo}
      </button>
    </div>
  );
}
