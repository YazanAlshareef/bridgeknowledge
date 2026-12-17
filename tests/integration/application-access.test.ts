import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { anonymousActor, type Actor } from "@/server/auth/context";
import { db } from "@/server/db/client";
import {
  applications,
  courses,
  guardianships,
  studentProfiles,
  users,
} from "@/server/db/schema";
import { AppError } from "@/server/errors";
import { ApplicationService } from "@/server/services/application.service";
import { ShortlistService } from "@/server/services/shortlist.service";

/**
 * Who may see and change an application.
 *
 * An application names a child, a school, a date and an amount of money. It
 * is the most personal record in this system, so these tests are mostly about
 * the NEGATIVE cases — the student next door, the parent with no verified
 * link, the anonymous visitor with a guessed id.
 */

const service = new ApplicationService();
const shortlist = new ShortlistService();

const ids = {
  owner: randomUUID(),
  stranger: randomUUID(),
  guardian: randomUUID(),
  unverifiedGuardian: randomUUID(),
  schoolAdmin: randomUUID(),
  wrongSchoolAdmin: randomUUID(),
};

let courseId: string;
let schoolId: string;
let applicationId: string;

function actorFor(
  userId: string,
  role: Actor extends never ? never : "student" | "parent",
): Actor {
  return {
    kind: "user",
    userId,
    role,
    schoolIds: [],
    guardedStudentIds: userId === ids.guardian ? [ids.owner] : [],
  };
}

const owner = actorFor(ids.owner, "student");
const stranger = actorFor(ids.stranger, "student");
const guardian = actorFor(ids.guardian, "parent");
const unverifiedGuardian = actorFor(ids.unverifiedGuardian, "parent");

beforeAll(async () => {
  await db()
    .insert(users)
    .values([
      {
        id: ids.owner,
        email: `owner-${ids.owner}@example.test`,
        role: "student",
        status: "active",
      },
      {
        id: ids.stranger,
        email: `stranger-${ids.stranger}@example.test`,
        role: "student",
        status: "active",
      },
      {
        id: ids.guardian,
        email: `guardian-${ids.guardian}@example.test`,
        role: "parent",
        status: "active",
      },
      {
        id: ids.unverifiedGuardian,
        email: `unverified-${ids.unverifiedGuardian}@example.test`,
        role: "parent",
        status: "active",
      },
      {
        id: ids.schoolAdmin,
        email: `school-admin-${ids.schoolAdmin}@example.test`,
        role: "school",
        status: "active",
      },
      {
        id: ids.wrongSchoolAdmin,
        email: `wrong-school-admin-${ids.wrongSchoolAdmin}@example.test`,
        role: "school",
        status: "active",
      },
    ]);

  // The owner's name — a school reviewing its applications needs to know
  // who applied, not just which course.
  await db()
    .insert(studentProfiles)
    .values({ userId: ids.owner, firstName: "Owner", lastName: "Student" });

  // An ACTIVE link for one guardian, a PENDING one for the other. The pending
  // link is the whole point: a row must grant nothing until it is verified.
  await db()
    .insert(guardianships)
    .values([
      {
        guardianUserId: ids.guardian,
        studentUserId: ids.owner,
        status: "active",
      },
      {
        guardianUserId: ids.unverifiedGuardian,
        studentUserId: ids.owner,
        status: "pending",
      },
    ]);

  const [course] = await db()
    .select({ id: courses.id, schoolId: courses.schoolId })
    .from(courses)
    .where(eq(courses.status, "published"))
    .limit(1);

  courseId = course.id;
  schoolId = course.schoolId;

  const created = await service.create(owner, { courseId, durationWeeks: 8 });
  applicationId = created.id;
});

afterAll(async () => {
  await db()
    .delete(applications)
    .where(eq(applications.studentUserId, ids.owner));
  await db()
    .delete(guardianships)
    .where(eq(guardianships.studentUserId, ids.owner));
  for (const id of Object.values(ids)) {
    await db().delete(users).where(eq(users.id, id));
  }
});

describe("creating an application", () => {
  it("captures the quote in the course's own currency", async () => {
    const created = await service.getById(owner, applicationId);

    expect(created.quotedTotalMinor).toBeGreaterThan(0);
    expect(created.quotedCurrency).toMatch(/^[A-Z]{3}$/);
    // Nothing is converted. The amount and its currency travel together.
    expect(created.school.id).toBe(schoolId);
  });

  it("lays out all nine journey stages up front", async () => {
    // The student should see the whole road from the first screen, not
    // discover stages as they arrive.
    const created = await service.getById(owner, applicationId);

    expect(created.journey).toHaveLength(9);
    expect(created.journey[0].stage).toBe("discovery");
    expect(created.journey[0].status).toBe("complete");
    expect(created.journey[8].stage).toBe("study");
  });

  it("gives a reference with no ambiguous characters", async () => {
    // A family reads this down a phone line; I/L/O/U must not appear.
    const created = await service.getById(owner, applicationId);

    expect(created.reference).toMatch(/^BK-[0-9A-HJKMNP-TV-Z]{6}$/);
  });

  it("records creation in the audit trail", async () => {
    const created = await service.getById(owner, applicationId);

    expect(created.history[0].fromStatus).toBeNull();
    expect(created.history[0].toStatus).toBe("draft");
  });

  it("refuses an unpublished or unknown course", async () => {
    await expect(
      service.create(owner, { courseId: randomUUID() }),
    ).rejects.toThrow(/not found/i);
  });
});

describe("reading an application", () => {
  it("lets the student who owns it read it", async () => {
    await expect(service.getById(owner, applicationId)).resolves.toBeDefined();
  });

  it("lets an ACTIVE guardian read it", async () => {
    await expect(
      service.getById(guardian, applicationId),
    ).resolves.toBeDefined();
  });

  it("refuses a guardian whose link is only pending", async () => {
    // The guardianships table is the ONLY basis for parental access, and a
    // row grants nothing until it is active. An unverified adult claiming a
    // learner's record is the exact failure this prevents.
    await expect(
      service.getById(unverifiedGuardian, applicationId),
    ).rejects.toThrow(AppError);
  });

  it("refuses another student", async () => {
    await expect(service.getById(stranger, applicationId)).rejects.toThrow(
      AppError,
    );
  });

  it("refuses an anonymous visitor", async () => {
    await expect(
      service.getById(anonymousActor, applicationId),
    ).rejects.toThrow(AppError);
  });

  it("says 'not found' rather than 'forbidden' to a stranger", async () => {
    // Distinguishing them would confirm that an application with this id
    // exists, to anyone willing to guess.
    const error = await service
      .getById(stranger, applicationId)
      .catch((caught: AppError) => caught);

    expect((error as AppError).code).toBe("not_found");
  });

  it("does not list another student's applications", async () => {
    const theirs = await service.listForActor(stranger);
    expect(theirs.map((a) => a.id)).not.toContain(applicationId);
  });

  it("refuses to list a student a parent does not guard", async () => {
    await expect(
      service.listForStudent(unverifiedGuardian, ids.owner),
    ).rejects.toThrow(AppError);
  });

  it("lets a verified guardian list the student's applications", async () => {
    const theirs = await service.listForStudent(guardian, ids.owner);
    expect(theirs.map((a) => a.id)).toContain(applicationId);
  });
});

describe("status transitions", () => {
  it("refuses a transition the state machine does not allow", async () => {
    // draft -> enrolled would skip the entire process.
    const error = await service
      .transition(owner, applicationId, "enrolled")
      .catch((caught: AppError) => caught);

    expect((error as AppError).code).toBe("conflict");
  });

  it("refuses a transition this role may not drive", async () => {
    // A student cannot issue themselves an offer. The transition is legal
    // from `under_review`; the ROLE is what is wrong, so this must be a
    // forbidden, not a conflict.
    await db()
      .update(applications)
      .set({ status: "under_review" })
      .where(eq(applications.id, applicationId));

    const error = await service
      .transition(owner, applicationId, "offer_issued")
      .catch((caught: AppError) => caught);

    expect((error as AppError).code).toBe("forbidden");

    await db()
      .update(applications)
      .set({ status: "draft" })
      .where(eq(applications.id, applicationId));
  });

  it("refuses a stranger outright", async () => {
    await expect(
      service.transition(stranger, applicationId, "submitted"),
    ).rejects.toThrow(AppError);
  });

  it("submits, and records both the status and the audit row", async () => {
    const submitted = await service.transition(
      owner,
      applicationId,
      "submitted",
      "Ready to go",
    );

    expect(submitted.status).toBe("submitted");
    expect(submitted.submittedAt).not.toBeNull();

    const last = submitted.history.at(-1);
    expect(last?.fromStatus).toBe("draft");
    expect(last?.toStatus).toBe("submitted");
    expect(last?.note).toBe("Ready to go");
  });
});

describe("journey steps", () => {
  it("refuses the applicant's own steps until the offer is accepted", async () => {
    const draft = await service.create(owner, { courseId, durationWeeks: 4 });
    for (const status of [
      "draft",
      "submitted",
      "under_review",
      "awaiting_documents",
      "conditional_offer",
      "offer_issued",
    ] as const) {
      await db()
        .update(applications)
        .set({ status })
        .where(eq(applications.id, draft.id));

      for (const stage of ["visa", "flight", "arrival"] as const) {
        const error = await service
          .setJourneyStep(owner, draft.id, stage, "complete")
          .catch((caught: unknown) => caught);
        expect(error, `${stage} on ${status}`).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("conflict");
      }
    }

    // Once the offer is accepted the same call goes through.
    await db()
      .update(applications)
      .set({ status: "offer_accepted" })
      .where(eq(applications.id, draft.id));
    const updated = await service.setJourneyStep(
      owner,
      draft.id,
      "flight",
      "complete",
    );
    expect(updated.journey.find((s) => s.stage === "flight")?.status).toBe(
      "complete",
    );
  });

  it("lets the owner mark a stage complete", async () => {
    // The tests in this file share one application and run in order, so put
    // its status back afterwards.
    const [before] = await db()
      .select({ status: applications.status })
      .from(applications)
      .where(eq(applications.id, applicationId));
    await db()
      .update(applications)
      .set({ status: "offer_accepted" })
      .where(eq(applications.id, applicationId));
    const updated = await service.setJourneyStep(
      owner,
      applicationId,
      "visa",
      "complete",
      "Appointment attended",
    );

    const visa = updated.journey.find((step) => step.stage === "visa");
    expect(visa?.status).toBe("complete");
    expect(visa?.completedAt).not.toBeNull();

    await db()
      .update(applications)
      .set({ status: before.status })
      .where(eq(applications.id, applicationId));
  });

  it("refuses a stranger", async () => {
    await expect(
      service.setJourneyStep(stranger, applicationId, "visa", "complete"),
    ).rejects.toThrow(AppError);
  });

  it("refuses a step change once the application has ended", async () => {
    // Withdrawn and cancelled applications are over; their journey must not
    // keep taking records (a flight "booked" on a withdrawn application).
    const withdrawn = await service.create(owner, {
      courseId,
      durationWeeks: 4,
    });
    await service.transition(owner, withdrawn.id, "submitted");
    await service.transition(owner, withdrawn.id, "withdrawn");

    const cancelled = await service.create(owner, {
      courseId,
      durationWeeks: 4,
    });
    await service.transition(owner, cancelled.id, "cancelled");

    for (const id of [withdrawn.id, cancelled.id]) {
      const error = await service
        .setJourneyStep(owner, id, "flight", "complete")
        .catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("conflict");

      const detail = await service.getById(owner, id);
      expect(
        detail.journey.find((step) => step.stage === "flight")?.status,
      ).not.toBe("complete");
    }
  });

  it("always returns the nine stages in canonical order", async () => {
    // The journey is a sequence and must always read as one, whatever order
    // the database returns rows in.
    const detail = await service.getById(owner, applicationId);
    expect(detail.journey.map((step) => step.stage)).toEqual([
      "discovery",
      "application",
      "acceptance",
      "visa",
      "accommodation",
      "flight",
      "pre_departure",
      "arrival",
      "study",
    ]);
  });
});

describe("shortlist", () => {
  it("requires a signed-in user", async () => {
    await expect(shortlist.list(anonymousActor)).rejects.toThrow(AppError);
  });

  it("saves, lists and removes a school", async () => {
    await shortlist.add(owner, { schoolId });

    const saved = await shortlist.list(owner);
    expect(saved.map((entry) => entry.school.id)).toContain(schoolId);
    expect(await shortlist.contains(owner, schoolId)).toBe(true);

    await shortlist.remove(owner, saved[0].id);
    expect(await shortlist.contains(owner, schoolId)).toBe(false);
  });

  it("is idempotent", async () => {
    // Saving twice must not error or create a duplicate row.
    await shortlist.add(owner, { schoolId });
    await shortlist.add(owner, { schoolId });

    const saved = await shortlist.list(owner);
    expect(saved.filter((e) => e.school.id === schoolId)).toHaveLength(1);

    await shortlist.remove(owner, saved[0].id);
  });

  it("does not let one user delete another's entry", async () => {
    await shortlist.add(owner, { schoolId });
    const [entry] = await shortlist.list(owner);

    // Scoped by userId in the WHERE clause, so a stranger's delete matches
    // no row rather than removing somebody else's saved school.
    await shortlist.remove(stranger, entry.id);

    expect(await shortlist.contains(owner, schoolId)).toBe(true);
    await shortlist.remove(owner, entry.id);
  });

  it("keeps one user's shortlist out of another's list", async () => {
    await shortlist.add(owner, { schoolId });
    expect(await shortlist.list(stranger)).toHaveLength(0);

    const [entry] = await shortlist.list(owner);
    await shortlist.remove(owner, entry.id);
  });
});

describe("school-side listing", () => {
  it("lists applications for a school the actor administers", async () => {
    const admin: Actor = {
      kind: "user",
      userId: ids.schoolAdmin,
      role: "school",
      schoolIds: [schoolId],
      guardedStudentIds: [],
    };

    const theirs = await service.listForSchool(admin, schoolId);
    expect(theirs.map((a) => a.id)).toContain(applicationId);

    // A list of applications with no name on them is not reviewable — the
    // school needs to know who applied.
    const mine = theirs.find((a) => a.id === applicationId);
    expect(mine?.student).toEqual({
      firstName: "Owner",
      lastName: "Student",
    });
  });

  it("refuses a school actor for a school it does not administer", async () => {
    const wrongAdmin: Actor = {
      kind: "user",
      userId: ids.wrongSchoolAdmin,
      role: "school",
      schoolIds: [randomUUID()],
      guardedStudentIds: [],
    };

    await expect(service.listForSchool(wrongAdmin, schoolId)).rejects.toThrow(
      AppError,
    );
  });

  it("refuses a student, even for their own application's school", async () => {
    await expect(service.listForSchool(owner, schoolId)).rejects.toThrow(
      AppError,
    );
  });

  it("refuses an anonymous visitor", async () => {
    await expect(
      service.listForSchool(anonymousActor, schoolId),
    ).rejects.toThrow(AppError);
  });
});

describe("school-side read and write", () => {
  it("lets an administrator of the school read the application", async () => {
    const admin: Actor = {
      kind: "user",
      userId: ids.schoolAdmin,
      role: "school",
      schoolIds: [schoolId],
      guardedStudentIds: [],
    };

    await expect(service.getById(admin, applicationId)).resolves.toBeDefined();
  });

  it("refuses a school actor for a different school", async () => {
    const wrongSchool: Actor = {
      kind: "user",
      userId: ids.wrongSchoolAdmin,
      role: "school",
      schoolIds: [randomUUID()],
      guardedStudentIds: [],
    };

    // "Not found", not merely some error: another school must not learn
    // that this application exists.
    await expect(
      service.getById(wrongSchool, applicationId),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("lets a school administrator drive a school-side transition", async () => {
    const admin: Actor = {
      kind: "user",
      userId: ids.schoolAdmin,
      role: "school",
      schoolIds: [schoolId],
      guardedStudentIds: [],
    };

    // The earlier "status transitions" block leaves the application at
    // "submitted"; a school may move it to "under_review".
    const updated = await service.transition(
      admin,
      applicationId,
      "under_review",
    );
    expect(updated.status).toBe("under_review");

    await service.transition(admin, applicationId, "conditional_offer");
    await service.transition(admin, applicationId, "offer_issued");
  });

  it("refuses a school actor driving a transition for another school", async () => {
    const wrongSchool: Actor = {
      kind: "user",
      userId: ids.wrongSchoolAdmin,
      role: "school",
      schoolIds: [randomUUID()],
      guardedStudentIds: [],
    };

    await expect(
      service.transition(wrongSchool, applicationId, "offer_accepted"),
    ).rejects.toThrow(AppError);
  });
});

describe("the journey steps belong to the applicant", () => {
  it("refuses a school marking the family's own steps", async () => {
    // Visa, flight, arrival and the rest are the applicant's record of their
    // preparations. The school reads them; it does not tick them off for the
    // family, and it used to be able to (the screen even offered it the
    // simulated flight booking).
    const admin: Actor = {
      kind: "user",
      userId: ids.schoolAdmin,
      role: "school",
      schoolIds: [schoolId],
      guardedStudentIds: [],
    };

    await expect(
      service.setJourneyStep(admin, applicationId, "flight", "complete"),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("not revealing that an application exists", () => {
  it("tells a stranger 'not found' on every write, not 'forbidden'", async () => {
    // "Forbidden" for a real id and "not found" for a made-up one would let
    // a stranger confirm which ids are real.
    await expect(
      service.transition(stranger, applicationId, "withdrawn"),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      service.setJourneyStep(stranger, applicationId, "visa", "complete"),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("answers a malformed id with 'not found', not a database error", async () => {
    await expect(
      service.transition(owner, "not-a-uuid", "withdrawn"),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      service.setJourneyStep(owner, "not-a-uuid", "visa", "complete"),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("a draft stays with the applicant", () => {
  it("is invisible to the school until it is submitted", async () => {
    // A fresh draft at the same school. The school must not see it, read it
    // or message about it: nothing has been sent to them yet.
    const draft = await service.create(owner, { courseId, durationWeeks: 4 });
    const admin: Actor = {
      kind: "user",
      userId: ids.schoolAdmin,
      role: "school",
      schoolIds: [schoolId],
      guardedStudentIds: [],
    };

    await expect(service.getById(admin, draft.id)).rejects.toMatchObject({
      code: "not_found",
    });
    const listed = await service.listForSchool(admin, schoolId);
    expect(listed.map((a) => a.id)).not.toContain(draft.id);
    const own = await service.listForActor(admin);
    expect(own.map((a) => a.id)).not.toContain(draft.id);
    await expect(
      service.transition(admin, draft.id, "under_review"),
    ).rejects.toMatchObject({ code: "not_found" });

    // Once submitted, it appears.
    await service.transition(owner, draft.id, "submitted");
    await expect(service.getById(admin, draft.id)).resolves.toBeDefined();
    expect(
      (await service.listForSchool(admin, schoolId)).map((a) => a.id),
    ).toContain(draft.id);
  });
});

describe("a draft cancelled without being submitted", () => {
  it("never reaches the school", async () => {
    // Found in review: visibility was "status is not draft", and a draft can
    // be cancelled directly. The school then saw an application that was
    // never sent to it, and the messages written on it. What matters is
    // whether it was ever submitted.
    const draft = await service.create(owner, { courseId, durationWeeks: 4 });
    await service.transition(owner, draft.id, "cancelled");
    const admin: Actor = {
      kind: "user",
      userId: ids.schoolAdmin,
      role: "school",
      schoolIds: [schoolId],
      guardedStudentIds: [],
    };

    await expect(service.getById(admin, draft.id)).rejects.toMatchObject({
      code: "not_found",
    });
    expect(
      (await service.listForSchool(admin, schoolId)).map((a) => a.id),
    ).not.toContain(draft.id);
    expect((await service.listForActor(admin)).map((a) => a.id)).not.toContain(
      draft.id,
    );
  });
});
