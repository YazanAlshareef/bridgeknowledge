"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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
import {
  STAGE_DESCRIPTION,
  STAGE_LABEL,
  STEP_STATUS_LABEL,
} from "./journey-labels";

export interface JourneyTimelineProps {
  application: ApplicationDetail;
  /** The role of the person looking at this page — a school sees the school's own actions, everyone else sees the applicant's. */
  viewerRole: UserRole;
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
}: JourneyTimelineProps) {
  const router = useRouter();
  const [pendingStage, setPendingStage] = useState<JourneyStage | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function transition(status: string) {
    setPendingStage("application");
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
      const payload = await response.json();
      if (!response.ok) {
        setError(payload?.error?.message ?? "That change could not be made.");
        return;
      }
      router.refresh();
    } finally {
      setPendingStage(null);
    }
  }

  async function setStep(
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ) {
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
      const payload = await response.json();
      if (!response.ok) {
        setError(payload?.error?.message ?? "That change could not be made.");
        return;
      }
      router.refresh();
    } finally {
      setPendingStage(null);
    }
  }

  return (
    <div>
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
              onTransition={transition}
              onSetStep={setStep}
            />
          </li>
        ))}
      </ol>
    </div>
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
  return (
    <div className="border-border-subtle bg-surface-raised rounded-token-lg border p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-ink font-semibold">{STAGE_LABEL[step.stage]}</h3>
        <span className="text-ink-muted text-xs font-medium tracking-wide uppercase">
          {STEP_STATUS_LABEL[step.status]}
        </span>
      </div>
      <p className="text-ink-muted mt-1 text-sm">
        {STAGE_DESCRIPTION[step.stage]}
      </p>

      {step.note && (
        <p className="border-border-subtle text-ink mt-3 border-t pt-3 text-sm">
          {step.note}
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
  if (viewerRole === "school" && APPLICANT_STAGES.has(step.stage)) {
    return (
      <p className="text-ink-muted text-sm">
        The applicant records this step themselves. The status above is what
        they have reported.
      </p>
    );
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
            {pending ? "Submitting…" : "Submit application"}
          </Button>
        );
      }
      if (
        ["submitted", "under_review", "awaiting_documents"].includes(
          application.status,
        )
      ) {
        return (
          <div className="flex items-center gap-3">
            <p className="text-ink-muted text-sm">
              With {application.school.name} for review.
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() => onTransition("withdrawn")}
              className="text-danger text-sm hover:underline disabled:opacity-60"
            >
              Withdraw
            </button>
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
            {pending ? "Saving…" : "Accept offer"}
          </Button>
        );
      }
      if (application.status === "conditional_offer") {
        return (
          <p className="text-ink-muted text-sm">
            A conditional offer has been made. The school will confirm once its
            conditions are met.
          </p>
        );
      }
      if (
        ["offer_accepted", "payment_pending", "confirmed", "enrolled"].includes(
          application.status,
        )
      ) {
        return (
          <p className="text-success text-sm font-medium">Offer accepted.</p>
        );
      }
      return (
        <p className="text-ink-muted text-sm">
          Waiting on the school&rsquo;s decision.
        </p>
      );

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
          <p className="text-success text-sm font-medium">Flight recorded.</p>
        );
      }
      return (
        <FlightBookingDemo
          destinationCity={application.city.nameEn}
          intendedStartDate={application.intendedStartDate}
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
          <p className="text-success text-sm font-medium">
            You&rsquo;re enrolled. Good luck!
          </p>
        );
      }
      const arrived =
        application.journey.find((s) => s.stage === "arrival")?.status ===
        "complete";
      if (!arrived) {
        return (
          <p className="text-ink-muted text-sm">
            This stage opens once you&rsquo;ve confirmed your arrival.
          </p>
        );
      }
      return (
        <Button
          disabled={pending}
          onClick={() => onSetStep("study", "complete")}
        >
          {pending ? "Saving…" : "Mark as studying"}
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
  if (status === "submitted") {
    return (
      <Button disabled={pending} onClick={() => onTransition("under_review")}>
        {pending ? "Saving…" : "Start review"}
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
            {pending ? "Saving…" : "Request documents"}
          </Button>
        ) : (
          <Button
            disabled={pending}
            onClick={() => onTransition("under_review")}
          >
            {pending ? "Saving…" : "Documents received"}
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
              Make conditional offer
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => onTransition("offer_issued")}
              className="text-primary text-sm hover:underline disabled:opacity-60"
            >
              Issue offer
            </button>
          </>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => onTransition("rejected")}
          className="text-danger text-sm hover:underline disabled:opacity-60"
        >
          Reject application
        </button>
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
  switch (status) {
    case "conditional_offer":
      return (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={pending}
            onClick={() => onTransition("offer_issued")}
          >
            {pending ? "Saving…" : "Issue offer"}
          </Button>
          <button
            type="button"
            disabled={pending}
            onClick={() => onTransition("rejected")}
            className="text-danger text-sm hover:underline disabled:opacity-60"
          >
            Reject application
          </button>
        </div>
      );

    case "offer_issued":
      return (
        <div className="space-y-2">
          <p className="text-ink-muted text-sm">
            Offer sent. Waiting on the applicant to accept.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => onTransition("rejected")}
            className="text-danger text-sm hover:underline disabled:opacity-60"
          >
            Rescind offer
          </button>
        </div>
      );

    case "offer_accepted":
      return (
        <Button
          disabled={pending}
          onClick={() => onTransition("payment_pending")}
        >
          {pending ? "Saving…" : "Move to payment"}
        </Button>
      );

    case "payment_pending":
      return (
        <Button disabled={pending} onClick={() => onTransition("confirmed")}>
          {pending ? "Saving…" : "Confirm payment received"}
        </Button>
      );

    case "confirmed":
      return (
        <Button disabled={pending} onClick={() => onTransition("enrolled")}>
          {pending ? "Saving…" : "Mark enrolled"}
        </Button>
      );

    case "enrolled":
      return <p className="text-success text-sm font-medium">Enrolled.</p>;

    default:
      return (
        <p className="text-ink-muted text-sm">
          Under review — no offer decision yet.
        </p>
      );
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
  const [date, setDate] = useState("");

  if (step.status === "complete") {
    return <p className="text-success text-sm font-medium">Recorded.</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-ink-muted text-sm">
        A typical student visa appointment asks for: your passport, the
        school&rsquo;s offer letter, proof of accommodation, and proof of funds.
        Bridge Knowledge does not book the appointment or issue the visa — the
        relevant consulate does.
      </p>
      <div>
        <label
          htmlFor="visa-date"
          className="text-ink mb-1 block text-sm font-medium"
        >
          Appointment date (once booked with the consulate)
        </label>
        <input
          id="visa-date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="border-border-subtle bg-surface text-ink focus:border-primary rounded-token border px-3 py-2 text-sm focus:outline-none"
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
        {pending ? "Saving…" : "Record appointment"}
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
  if (step.status === "complete") {
    return <p className="text-success text-sm font-medium">Confirmed.</p>;
  }

  if (!application.accommodation) {
    return (
      <p className="text-ink-muted text-sm">
        No accommodation was chosen when this application was started. Contact
        the school directly, or start a new application with accommodation
        selected.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-ink text-sm">{application.accommodation.name}</p>
      <Button
        disabled={pending}
        onClick={() => onSetStep("accommodation", "complete")}
      >
        {pending ? "Saving…" : "Confirm accommodation"}
      </Button>
    </div>
  );
}

const CHECKLIST_ITEMS = [
  "Passport, valid for at least six months",
  "Printed offer letter and visa",
  "Proof of accommodation",
  "Travel and health insurance",
  "Enough local currency for the first few days",
];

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
  const [checked, setChecked] = useState<Set<string>>(new Set());

  if (step.status === "complete") {
    return <p className="text-success text-sm font-medium">All set.</p>;
  }

  const allChecked = checked.size === CHECKLIST_ITEMS.length;

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {CHECKLIST_ITEMS.map((item) => (
          <li key={item}>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={checked.has(item)}
                onChange={(event) => {
                  const next = new Set(checked);
                  if (event.target.checked) next.add(item);
                  else next.delete(item);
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
        {pending ? "Saving…" : "Everything is ready"}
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
  const [note, setNote] = useState("");

  if (step.status === "complete") {
    return (
      <p className="text-success text-sm font-medium">Arrival confirmed.</p>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <label
          htmlFor="arrival-note"
          className="text-ink mb-1 block text-sm font-medium"
        >
          Anything worth noting? (optional)
        </label>
        <input
          id="arrival-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="e.g. picked up by the school's airport service"
          className="border-border-subtle bg-surface text-ink placeholder-ink-muted focus:border-primary rounded-token w-full border px-3 py-2 text-sm focus:outline-none"
        />
      </div>
      <Button
        disabled={pending}
        onClick={() => onSetStep("arrival", "complete", note || undefined)}
      >
        {pending ? "Saving…" : "Confirm I\u2019ve arrived"}
      </Button>
    </div>
  );
}
