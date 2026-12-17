import { randomBytes } from "node:crypto";

import { and, asc, desc, eq, isNotNull, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import {
  canAccessApplication,
  type ApplicationAccessSubject,
  type ApplicationAction,
} from "@/server/auth/application-access";
import {
  assertCanAccessStudent,
  assertCanAdministerSchool,
  requireUser,
  type Actor,
} from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  accommodations,
  agentLinks as agentLinksTable,
  applicationJourneySteps,
  applicationStatusEvents,
  applications,
  cities,
  countries,
  coursePriceTiers,
  courses,
  guardianships,
  parentProfiles,
  schools,
  studentProfiles,
} from "@/server/db/schema";
import { cityNameAr } from "@/server/domain/city-names-ar";
import type { PriceBasis } from "@/server/domain/catalogue";
import {
  APPLICANT_STAGES,
  applicantStageIsOpen,
  checkTransition,
} from "@/server/domain/application-status";
import { computeQuote, QuoteError, type Quote } from "@/server/domain/quote";
import {
  JOURNEY_STAGES,
  type ApplicationStatus,
  type JourneyStage,
  type JourneyStepStatus,
  type PublicationStatus,
} from "@/server/domain/enums";
import {
  conflict,
  forbidden,
  internalError,
  notFound,
  validationFailed,
} from "@/server/errors";
import { visibleApplicationsScope } from "@/server/auth/application-scope";

const PUBLISHED = "published" satisfies PublicationStatus;

/**
 * Applications, and the nine-stage journey attached to each one.
 *
 * Every method takes an `Actor` first and checks ownership against it. An
 * application is the most personal record in this system — it names a child,
 * a school, a date and an amount of money — so "may this actor see this?" is
 * answered here, against `canAccessApplication`, and never inferred from a URL.
 */

export interface JourneyStep {
  stage: JourneyStage;
  status: JourneyStepStatus;
  note: string | null;
  completedAt: Date | null;
}

export interface ApplicationSummary {
  id: string;
  reference: string;
  status: ApplicationStatus;
  currentStage: JourneyStage;
  intendedStartDate: string | null;
  durationWeeks: number | null;
  quotedTotalMinor: number | null;
  quotedCurrency: string | null;
  submittedAt: Date | null;
  createdAt: Date;
  school: { id: string; slug: string; name: string };
  /** `nameAr` is null where the catalogue has no Arabic name yet. */
  city: { nameEn: string; nameAr: string | null };
  country: { nameEn: string; nameAr: string | null };
  /** `priceNote` is the school's course note (an applicant-only course starts "Only for"). */
  course: { id: string; name: string; slug: string; priceNote?: string | null };
  /** Who applied. A school reviewing a list of applications needs to know this. */
  student: { firstName: string; lastName: string };
}

export interface ApplicationDetail extends ApplicationSummary {
  accommodation: { id: string; name: string } | null;
  journey: JourneyStep[];
  history: {
    fromStatus: ApplicationStatus | null;
    toStatus: ApplicationStatus;
    note: string | null;
    createdAt: Date;
  }[];
}

const createSchema = z
  .object({
    courseId: z.uuid(),
    accommodationId: z.uuid().optional(),
    intendedStartDate: z.iso.date().optional(),
    /**
     * A real number (not a coerced string, array or boolean). Its limits are
     * the COURSE's own, checked by `computeQuote`, which also refuses a total
     * too large to store: an open-ended course may run past 520 weeks.
     */
    durationWeeks: z.number().int().optional(),
    /**
     * The total and currency the person was shown. When both are sent and the
     * server's quote differs (the price moved since the page loaded), the
     * request is a 409 with the fresh quote and nothing is created. Omitted,
     * the server quotes and stores whatever the price is now (mobile and older
     * pages).
     */
    expectedTotalMinor: z.number().int().min(0).optional(),
    // Compared case-insensitively (`courses.price_currency` has no upper-case
    // CHECK), so the page's own submit never 422s over a stored "gbp".
    expectedCurrency: z
      .string()
      .regex(/^[A-Za-z]{3}$/)
      .transform((value) => value.toUpperCase())
      .optional(),
    /**
     * Whose application this is, when it is not the caller's own. A parent
     * may name a child in their ACTIVE guardianships (D-0023); an agent must
     * name a student it has an ACTIVE link to (D-0026).
     */
    studentUserId: z.uuid().optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.expectedTotalMinor === undefined) ===
      (value.expectedCurrency === undefined),
    {
      message:
        "expectedTotalMinor and expectedCurrency are sent together or not at all",
      path: ["expectedTotalMinor"],
    },
  );

/**
 * A human-quotable reference, e.g. BK-7F3K9Q.
 *
 * Crockford-style alphabet: no I, L, O or U, so a family reading it down a
 * phone line cannot turn a 1 into an I or an O into a 0.
 */
const REFERENCE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function generateReference(): string {
  const bytes = randomBytes(6);
  let out = "";
  for (const byte of bytes) {
    out += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length];
  }
  return `BK-${out}`;
}

export class ApplicationService {
  /**
   * Start an application against a published course.
   *
   * Creates it as a `draft` with all nine journey steps laid out, so the
   * student can see the whole road from the first screen rather than
   * discovering stages as they arrive.
   */
  async create(actor: Actor, params: unknown): Promise<ApplicationDetail> {
    const user = requireUser(actor);
    const parsed = this.parse(createSchema, params);

    if (
      user.role !== "student" &&
      user.role !== "parent" &&
      user.role !== "agent"
    ) {
      throw forbidden(
        "Only a student, a parent or an agent can start an application.",
      );
    }
    // An agent always applies FOR someone else: an application with the
    // agent as its student would be nobody's (naming itself was allowed,
    // found in review; the database refuses it too).
    if (
      user.role === "agent" &&
      (!parsed.studentUserId || parsed.studentUserId === user.userId)
    ) {
      throw forbidden("Choose the student you are applying for.");
    }

    // Whose application this is. By default the person applying. A parent
    // may name a child they hold an ACTIVE guardianship of (D-0023); an agent
    // must name a student with an ACTIVE agent link (D-0026), checked inside
    // the transaction below. Nobody else may name anyone, and a pending or
    // revoked link is no link.
    let subjectUserId = user.userId;
    if (parsed.studentUserId && parsed.studentUserId !== user.userId) {
      if (
        user.role !== "agent" &&
        !(
          user.role === "parent" &&
          user.guardedStudentIds.includes(parsed.studentUserId)
        )
      ) {
        throw forbidden("You can only apply for a student you are linked to.");
      }
      subjectUserId = parsed.studentUserId;
    }

    const created = await db().transaction(async (tx) => {
      /*
       * The course is read INSIDE this transaction and share-locked, so the
       * price quoted below is the price this row holds when the application is
       * inserted: an edit to the course waits for this transaction rather than
       * landing between the read and the insert.
       */
      const [course] = await tx
        .select({
          id: courses.id,
          schoolId: courses.schoolId,
          priceAmountMinor: courses.priceAmountMinor,
          priceCurrency: courses.priceCurrency,
          enrolmentFeeMinor: courses.enrolmentFeeMinor,
          enrolmentFeePublished: courses.enrolmentFeePublished,
          priceUnit: courses.priceUnit,
          minWeeks: courses.minWeeks,
          maxWeeks: courses.maxWeeks,
          priceBasis: courses.priceBasis,
        })
        .from(courses)
        .innerJoin(schools, eq(schools.id, courses.schoolId))
        .where(
          and(
            eq(courses.id, parsed.courseId),
            eq(courses.status, PUBLISHED),
            eq(schools.status, PUBLISHED),
          ),
        )
        .limit(1)
        .for("share", { of: courses });

      if (!course) throw notFound("Course not found.");

      /*
       * Who may apply is settled BEFORE anything is said about the price or the
       * weeks, so a revoked parent or an unlinked agent is told "no" and not
       * "the price changed, try again". Lock order is the course row, then the
       * link row, and nothing here takes them the other way round.
       */
      // The agent's link, checked and share-locked in the same transaction
      // as the insert. A revoke updates this row, so it waits for this
      // transaction and then clears the agent from the new application
      // too. Checked before the transaction, a revoke landing in between
      // left the agent on it (found in review).
      // The same for a parent applying for a child: `guardedStudentIds` was
      // read when the request began, and a revoke can land before this
      // insert (found in review). Share-locked for the same reason.
      if (user.role === "parent" && subjectUserId !== user.userId) {
        const [guardianship] = await tx
          .select({ id: guardianships.id })
          .from(guardianships)
          .where(
            and(
              eq(guardianships.guardianUserId, user.userId),
              eq(guardianships.studentUserId, subjectUserId),
              eq(guardianships.status, "active"),
            ),
          )
          .for("share");
        if (!guardianship) {
          throw forbidden(
            "You can only apply for a student you are linked to.",
          );
        }
      }
      if (user.role === "agent") {
        const [link] = await tx
          .select({ id: agentLinksTable.id })
          .from(agentLinksTable)
          .where(
            and(
              eq(agentLinksTable.agentUserId, user.userId),
              eq(agentLinksTable.studentUserId, subjectUserId),
              eq(agentLinksTable.status, "active"),
            ),
          )
          .for("share");
        if (!link) {
          throw forbidden(
            "You can only apply for a student you are linked to.",
          );
        }
      }

      if (parsed.accommodationId) {
        const [accommodation] = await tx
          .select({ id: accommodations.id })
          .from(accommodations)
          .where(
            and(
              eq(accommodations.id, parsed.accommodationId),
              eq(accommodations.schoolId, course.schoolId),
              eq(accommodations.status, PUBLISHED),
            ),
          )
          .limit(1);

        if (!accommodation) {
          throw notFound("Accommodation not found at that school.");
        }
      }

      /*
       * The quote is captured NOW, in the course's own currency.
       *
       * A later catalogue edit must not silently change what this family was
       * told. Nothing is converted: the amount and its currency travel
       * together, exactly as they do everywhere else in this system.
       *
       * `computeQuote` is the same function the course page runs while a family
       * chooses weeks, so the figure they saw is the figure stored here. It
       * also enforces the course's own `minWeeks..maxWeeks` and refuses to
       * quote a per-week price with no weeks: a 422 saying which rule, not a
       * quietly wrong total. A course the quote cannot be computed for at all
       * (a price unit that is not per week or per course, unusable limits) is
       * a fault in the catalogue row, so a 500, not something the caller did.
       */
      const weeks = parsed.durationWeeks ?? null;
      const priceTiers = await tx
        .select({
          fromWeeks: coursePriceTiers.fromWeeks,
          priceMinor: coursePriceTiers.priceMinor,
        })
        .from(coursePriceTiers)
        .where(eq(coursePriceTiers.courseId, course.id));
      let quote: Quote;
      try {
        quote = computeQuote({
          ...course,
          priceBasis: course.priceBasis as PriceBasis | null,
          priceTiers,
          weeks,
        });
      } catch (error) {
        if (error instanceof QuoteError) throw this.quoteFailure(error);
        throw error;
      }
      // A guide price ('from' / 'estimate' with no ladder) is never stored as
      // a total: the application records no figure and the school confirms it.
      const quotedTotalMinor = quote.indicative ? null : quote.totalMinor;

      /*
       * The person confirmed a figure. If the price moved since the page that
       * showed it loaded, say so with the new quote and create nothing: the
       * copy says the price is locked at submission, so the lock must be on
       * what they saw.
       */
      if (
        !quote.indicative &&
        parsed.expectedTotalMinor !== undefined &&
        (parsed.expectedTotalMinor !== quote.totalMinor ||
          parsed.expectedCurrency !== quote.currency.toUpperCase())
      ) {
        throw conflict("The price has changed since you last saw it.", {
          reason: "quote_changed",
          quote,
          course: {
            priceAmountMinor: course.priceAmountMinor,
            priceCurrency: course.priceCurrency,
            priceUnit: course.priceUnit,
            enrolmentFeeMinor: course.enrolmentFeeMinor,
            minWeeks: course.minWeeks,
            maxWeeks: course.maxWeeks,
          },
        });
      }

      const [application] = await tx
        .insert(applications)
        .values({
          reference: generateReference(),
          studentUserId: subjectUserId,
          createdByUserId: user.userId,
          // A parent is recorded on every application they make. Applying
          // for a linked child, the child is the subject; applying without
          // naming one, the parent is (the pre-D-0023 behaviour, kept so a
          // parent without a linked account can still apply).
          parentUserId: user.role === "parent" ? user.userId : null,
          // An agent is recorded as the assigned agent, which is the one
          // thing that gives it access to this application afterwards
          // (`canAccessApplication`), and only to this one.
          assignedAgentUserId: user.role === "agent" ? user.userId : null,
          schoolId: course.schoolId,
          courseId: course.id,
          accommodationId: parsed.accommodationId ?? null,
          status: "draft",
          currentStage: "application",
          intendedStartDate: parsed.intendedStartDate ?? null,
          durationWeeks: weeks,
          quotedTotalMinor,
          quotedCurrency: quote.indicative ? null : course.priceCurrency,
        })
        .returning({ id: applications.id });

      await tx.insert(applicationStatusEvents).values({
        applicationId: application.id,
        fromStatus: null,
        toStatus: "draft",
        actorUserId: user.userId,
        note: "Application started",
      });

      // Lay out all nine stages up front. `discovery` is already behind them
      // — they found the school — and `application` is where they now are.
      await tx.insert(applicationJourneySteps).values(
        JOURNEY_STAGES.map((stage) => {
          const status: JourneyStepStatus =
            stage === "discovery"
              ? "complete"
              : stage === "application"
                ? "in_progress"
                : "not_started";
          return { applicationId: application.id, stage, status };
        }),
      );

      return application;
    });

    return this.getById(actor, created.id);
  }

  /**
   * Applications this actor may see, newest first.
   *
   * One endpoint, branched by role. Which applications each role gets is
   * `visibleApplicationsScope` (`src/server/auth/application-scope.ts`):
   *
   * - a student: their own;
   * - a parent: their own, and those of the students they are an ACTIVE
   *   guardian of (being recorded on an application grants nothing);
   * - an agent: the applications assigned to them;
   * - school staff: applications to their own schools, once submitted;
   * - an administrator: none here (they read by id).
   *
   * That SQL is pinned to the single-row rule, `canAccessApplication`, by
   * `tests/integration/application-scope.test.ts`.
   */
  async listForActor(actor: Actor): Promise<ApplicationSummary[]> {
    const user = requireUser(actor);

    // The one visibility rule, shared with the messaging "unread" flag.
    const scope = visibleApplicationsScope(user);

    return this.listSummaries(scope);
  }

  /**
   * Applications to one school, subject to the access rules.
   *
   * The explicit single-school counterpart to `listForActor`'s school
   * branch: a school-scoped page names the school it is showing, and this
   * is what checks the actor is actually allowed to see it, rather than
   * trusting a `schoolId` the page happened to be opened with.
   */
  async listForSchool(
    actor: Actor,
    schoolId: string,
  ): Promise<ApplicationSummary[]> {
    // Throws for anyone who is not an administrator of THIS school (and not
    // an admin/system actor, who bypass the check).
    assertCanAdministerSchool(actor, schoolId);

    return this.listSummaries(
      and(
        eq(applications.schoolId, schoolId),
        isNotNull(applications.submittedAt),
      ),
    );
  }

  /** Applications belonging to one student, subject to the access rules. */
  async listForStudent(
    actor: Actor,
    studentUserId: string,
  ): Promise<ApplicationSummary[]> {
    // Throws for a parent without an ACTIVE guardianship, and for anyone else
    // who is not the student or an admin.
    assertCanAccessStudent(actor, studentUserId);

    return this.listSummaries(eq(applications.studentUserId, studentUserId));
  }

  /** One application with its journey and audit history. */
  async getById(
    actor: Actor,
    applicationId: string,
  ): Promise<ApplicationDetail> {
    if (!z.uuid().safeParse(applicationId).success) {
      throw notFound("Application not found.");
    }

    const [row] = await db()
      .select({
        ...this.summaryColumns(),
        studentUserId: applications.studentUserId,
        parentUserId: applications.parentUserId,
        assignedAgentUserId: applications.assignedAgentUserId,
        accommodationId: accommodations.id,
        accommodationName: accommodations.name,
      })
      .from(applications)
      .innerJoin(schools, eq(schools.id, applications.schoolId))
      .innerJoin(cities, eq(cities.id, schools.cityId))
      .innerJoin(countries, eq(countries.code, cities.countryCode))
      .innerJoin(courses, eq(courses.id, applications.courseId))
      // Left, not inner: `studentUserId` names whoever applied — a student
      // account or a parent applying on their own behalf — and the name
      // lives in that role's own profile table, never in `users` itself.
      .leftJoin(
        studentProfiles,
        eq(studentProfiles.userId, applications.studentUserId),
      )
      .leftJoin(
        parentProfiles,
        eq(parentProfiles.userId, applications.studentUserId),
      )
      .leftJoin(
        accommodations,
        eq(accommodations.id, applications.accommodationId),
      )
      .where(eq(applications.id, applicationId))
      .limit(1);

    if (!row) throw notFound("Application not found.");

    this.assertAccess(actor, row, "read");

    const journey = await db()
      .select({
        stage: applicationJourneySteps.stage,
        status: applicationJourneySteps.status,
        note: applicationJourneySteps.note,
        completedAt: applicationJourneySteps.completedAt,
      })
      .from(applicationJourneySteps)
      .where(eq(applicationJourneySteps.applicationId, applicationId));

    const history = await db()
      .select({
        fromStatus: applicationStatusEvents.fromStatus,
        toStatus: applicationStatusEvents.toStatus,
        note: applicationStatusEvents.note,
        createdAt: applicationStatusEvents.createdAt,
      })
      .from(applicationStatusEvents)
      .where(eq(applicationStatusEvents.applicationId, applicationId))
      .orderBy(
        asc(applicationStatusEvents.createdAt),
        asc(applicationStatusEvents.id),
      );

    // Ordered by the canonical stage list, not by whatever the database
    // returns: the journey is a sequence and must always read as one.
    const byStage = new Map(journey.map((step) => [step.stage, step]));

    return {
      ...this.toSummary(row),
      accommodation: row.accommodationId
        ? { id: row.accommodationId, name: row.accommodationName ?? "" }
        : null,
      journey: JOURNEY_STAGES.map((stage) => ({
        stage,
        status: byStage.get(stage)?.status ?? "not_started",
        note: byStage.get(stage)?.note ?? null,
        completedAt: byStage.get(stage)?.completedAt ?? null,
      })),
      history,
    };
  }

  /**
   * Move an application to a new status.
   *
   * Three separate gates, and all three must pass:
   *  1. the transition exists in the domain state machine;
   *  2. this actor's ROLE may drive that transition;
   *  3. this actor is attached to THIS application.
   *
   * A school may move any of its applications to `offer_issued`; it may not
   * move somebody else's. A student may withdraw their own; they may not
   * issue themselves an offer.
   */
  async transition(
    actor: Actor,
    applicationId: string,
    toStatus: ApplicationStatus,
    note?: string,
  ): Promise<ApplicationDetail> {
    const user = requireUser(actor);
    // Checked before the query: a malformed id is a client error, and would
    // otherwise reach Postgres as an invalid uuid literal and come back 500.
    if (!z.uuid().safeParse(applicationId).success) {
      throw notFound("Application not found.");
    }

    const [row] = await db()
      .select({
        id: applications.id,
        status: applications.status,
        studentUserId: applications.studentUserId,
        parentUserId: applications.parentUserId,
        assignedAgentUserId: applications.assignedAgentUserId,
        schoolId: applications.schoolId,
        submittedAt: applications.submittedAt,
      })
      .from(applications)
      .where(eq(applications.id, applicationId))
      .limit(1);

    if (!row) throw notFound("Application not found.");

    this.assertAccess(actor, row, "transition_status");

    /*
     * The domain module owns both questions — is this transition legal, and
     * may this ROLE drive it — and distinguishes them, which matters: an
     * illegal transition is a 409, a forbidden one is a 403, and collapsing
     * them would tell a student that withdrawing is impossible when in fact
     * it is simply not theirs to do from here.
     */
    const check = checkTransition(row.status, toStatus, user.role);
    if (!check.ok) {
      if (check.reason === "invalid_transition") {
        throw conflict(
          `An application cannot go from ${row.status} to ${toStatus}.`,
        );
      }
      throw forbidden(`Your role cannot move an application to ${toStatus}.`);
    }

    await db().transaction(async (tx) => {
      await tx
        .update(applications)
        .set({
          status: toStatus,
          updatedAt: new Date(),
          ...(toStatus === "submitted" ? { submittedAt: new Date() } : {}),
          ...(toStatus === "offer_issued" || toStatus === "rejected"
            ? { decisionAt: new Date() }
            : {}),
          ...(this.stageForStatus(toStatus)
            ? { currentStage: this.stageForStatus(toStatus)! }
            : {}),
        })
        .where(eq(applications.id, applicationId));

      // Append-only. This row is what makes a decision defensible months
      // later when a family asks why.
      await tx.insert(applicationStatusEvents).values({
        applicationId,
        fromStatus: row.status,
        toStatus,
        actorUserId: user.userId,
        note: note ?? null,
      });

      const stage = this.stageForStatus(toStatus);
      if (stage) {
        await tx
          .update(applicationJourneySteps)
          .set({ status: "in_progress", updatedAt: new Date() })
          .where(
            and(
              eq(applicationJourneySteps.applicationId, applicationId),
              eq(applicationJourneySteps.stage, stage),
            ),
          );
      }
    });

    return this.getById(actor, applicationId);
  }

  /** Update one journey step — used by the stage screens. */
  async setJourneyStep(
    actor: Actor,
    applicationId: string,
    stage: JourneyStage,
    status: JourneyStepStatus,
    note?: string,
  ): Promise<ApplicationDetail> {
    requireUser(actor);
    if (!z.uuid().safeParse(applicationId).success) {
      throw notFound("Application not found.");
    }

    const [row] = await db()
      .select({
        studentUserId: applications.studentUserId,
        parentUserId: applications.parentUserId,
        assignedAgentUserId: applications.assignedAgentUserId,
        schoolId: applications.schoolId,
        submittedAt: applications.submittedAt,
        status: applications.status,
      })
      .from(applications)
      .where(eq(applications.id, applicationId))
      .limit(1);

    if (!row) throw notFound("Application not found.");
    // "update", not "transition_status": the journey steps (visa, flight,
    // arrival, …) are the applicant's own record of their preparations. A
    // school reads them but never marks them done on the family's behalf;
    // the school moves an application through `transition` instead.
    this.assertAccess(actor, row, "update");

    // An application that has ended takes no more records. Without this, the
    // API let a family "book" a flight on one they had withdrawn.
    if (
      row.status === "withdrawn" ||
      row.status === "cancelled" ||
      row.status === "rejected"
    ) {
      throw conflict("This application has ended, so it can no longer change.");
    }

    // Visa, flight, arrival and the other applicant steps open once the offer
    // is accepted, not before.
    if (APPLICANT_STAGES.includes(stage) && !applicantStageIsOpen(row.status)) {
      throw conflict(
        "This step opens once your offer is accepted, so it can't be recorded yet.",
      );
    }

    await db()
      .update(applicationJourneySteps)
      .set({
        status,
        note: note ?? null,
        completedAt: status === "complete" ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(applicationJourneySteps.applicationId, applicationId),
          eq(applicationJourneySteps.stage, stage),
        ),
      );

    return this.getById(actor, applicationId);
  }

  /** The journey stage an application enters when it reaches a status. */
  private stageForStatus(status: ApplicationStatus): JourneyStage | null {
    switch (status) {
      case "submitted":
      case "under_review":
      case "awaiting_documents":
        return "application";
      case "conditional_offer":
      case "offer_issued":
      case "offer_accepted":
        return "acceptance";
      case "payment_pending":
      case "confirmed":
        return "visa";
      case "enrolled":
        return "study";
      default:
        return null;
    }
  }

  /**
   * The one access check for applications, delegating to the shared
   * `canAccessApplication` predicate so this service and every other surface
   * (messaging, future mobile endpoints) answer "who may do this?" the same
   * way.
   *
   * Someone who may not even read the application is told it does not
   * exist, so a guessed id cannot confirm that it does. Someone who may read
   * it but not do this particular thing is told so plainly.
   */
  private assertAccess(
    actor: Actor,
    application: ApplicationAccessSubject,
    action: ApplicationAction,
  ): void {
    if (!canAccessApplication(actor, application, "read")) {
      throw notFound("Application not found.");
    }
    if (!canAccessApplication(actor, application, action)) {
      throw forbidden("You cannot change this application.");
    }
  }

  /**
   * Application summaries matching `where`, newest first.
   *
   * The one list query behind `listForActor`, `listForSchool` and
   * `listForStudent`; each of those decides WHO may ask and WHICH rows, and
   * this decides nothing about access. `getById` has its own query because
   * it also needs the accommodation and the ids its access check reads.
   */
  private async listSummaries(where: SQL | undefined) {
    const rows = await db()
      .select(this.summaryColumns())
      .from(applications)
      .innerJoin(schools, eq(schools.id, applications.schoolId))
      .innerJoin(cities, eq(cities.id, schools.cityId))
      .innerJoin(countries, eq(countries.code, cities.countryCode))
      .innerJoin(courses, eq(courses.id, applications.courseId))
      // Left, not inner: `studentUserId` names whoever applied — a student
      // account or a parent applying on their own behalf — and the name
      // lives in that role's own profile table, never in `users` itself.
      .leftJoin(
        studentProfiles,
        eq(studentProfiles.userId, applications.studentUserId),
      )
      .leftJoin(
        parentProfiles,
        eq(parentProfiles.userId, applications.studentUserId),
      )
      .where(where)
      .orderBy(desc(applications.createdAt), asc(applications.id));

    return rows.map((row) => this.toSummary(row));
  }

  private summaryColumns() {
    return {
      id: applications.id,
      reference: applications.reference,
      status: applications.status,
      currentStage: applications.currentStage,
      intendedStartDate: applications.intendedStartDate,
      durationWeeks: applications.durationWeeks,
      quotedTotalMinor: applications.quotedTotalMinor,
      quotedCurrency: applications.quotedCurrency,
      submittedAt: applications.submittedAt,
      createdAt: applications.createdAt,
      schoolId: schools.id,
      schoolSlug: schools.slug,
      schoolName: schools.name,
      cityNameEn: cities.nameEn,
      citySlug: cities.slug,
      cityNameAr: cities.nameAr,
      countryNameEn: countries.nameEn,
      countryNameAr: countries.nameAr,
      courseId: courses.id,
      courseSlug: courses.slug,
      courseName: courses.name,
      coursePriceNote: courses.priceNote,
      studentFirstName:
        sql<string>`coalesce(${studentProfiles.firstName}, ${parentProfiles.firstName})`.as(
          "student_first_name",
        ),
      studentLastName:
        sql<string>`coalesce(${studentProfiles.lastName}, ${parentProfiles.lastName})`.as(
          "student_last_name",
        ),
    };
  }

  private toSummary(
    row: ReturnType<ApplicationService["summaryColumns"]> extends infer _
      ? {
          id: string;
          reference: string;
          status: ApplicationStatus;
          currentStage: JourneyStage;
          intendedStartDate: string | null;
          durationWeeks: number | null;
          quotedTotalMinor: number | null;
          quotedCurrency: string | null;
          submittedAt: Date | null;
          createdAt: Date;
          schoolId: string;
          schoolSlug: string;
          schoolName: string;
          cityNameEn: string;
          citySlug: string;
          cityNameAr: string | null;
          countryNameEn: string;
          countryNameAr: string | null;
          courseId: string;
          courseSlug: string;
          courseName: string;
          coursePriceNote: string | null;
          studentFirstName: string;
          studentLastName: string;
        }
      : never,
  ): ApplicationSummary {
    return {
      id: row.id,
      reference: row.reference,
      status: row.status,
      currentStage: row.currentStage,
      intendedStartDate: row.intendedStartDate,
      durationWeeks: row.durationWeeks,
      quotedTotalMinor: row.quotedTotalMinor,
      quotedCurrency: row.quotedCurrency,
      submittedAt: row.submittedAt,
      createdAt: row.createdAt,
      school: { id: row.schoolId, slug: row.schoolSlug, name: row.schoolName },
      city: {
        nameEn: row.cityNameEn,
        nameAr: cityNameAr(row.citySlug, row.cityNameAr),
      },
      country: { nameEn: row.countryNameEn, nameAr: row.countryNameAr },
      course: {
        id: row.courseId,
        slug: row.courseSlug,
        name: row.courseName,
        priceNote: row.coursePriceNote,
      },
      student: {
        firstName: row.studentFirstName,
        lastName: row.studentLastName,
      },
    };
  }

  /**
   * A quote that could not be computed, as the error the caller should see.
   * What the person chose or typed is a 422 that names the rule (`reason`) and
   * the course's limits, so a client can say it in its own language; a course
   * the quote can never be computed for is a catalogue fault, a 500.
   */
  private quoteFailure(error: QuoteError) {
    if (error.code === "unit_unsupported" || error.code === "limits_invalid") {
      return internalError(undefined, { cause: error });
    }
    return validationFailed(error.message, {
      reason: error.code,
      minWeeks: error.minWeeks,
      maxWeeks: error.maxWeeks,
    });
  }

  private parse<T extends z.ZodType>(schema: T, params: unknown): z.infer<T> {
    const result = schema.safeParse(params);
    if (result.success) return result.data;
    throw validationFailed(
      result.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; "),
      { reason: "invalid_request" },
    );
  }
}
