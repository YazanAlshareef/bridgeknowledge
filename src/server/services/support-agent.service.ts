import { z } from "zod";

import type { Actor } from "@/server/auth/context";
import type { ApplicationStatus, JourneyStage } from "@/server/domain/enums";
import {
  humanReviewReasons,
  type HumanReviewReason,
} from "@/server/domain/sales-advisor";
import { AppError } from "@/server/errors";

import { parseOrFail } from "./ai-agent-shared";
import { beginTask, executions, runtimeActor } from "./ai-agent-inprocess";
import { ApplicationService } from "./application.service";
import { KnowledgeService, type KnowledgeMatch } from "./knowledge.service";

/**
 * The Customer Support agent, website text channel only (D-0038).
 *
 * It answers from VERIFIED, PUBLIC knowledge articles and, for a signed-in
 * person who names one of their own applications, from that application's
 * status. If neither settles the question it says so and offers a person. It
 * uses no language model, sends nothing and takes no sensitive action, so there
 * is nothing here that needs an approval yet.
 *
 * The question text is read, answered from and dropped: the execution records
 * only its length and which flags were raised. A person's words are kept only
 * if they choose to send them to the team (`SupportCaseService`).
 */

const AGENT_KEY = "omnichannel-support";
const runtime = runtimeActor(AGENT_KEY);

const inputSchema = z
  .object({
    question: z.string().trim().min(3).max(1000),
    applicationId: z.uuid().optional(),
    locale: z.enum(["en", "ar"]).default("en"),
  })
  .strict();

export type SupportOutcome = "answered" | "needs_person" | "unavailable";

export interface SupportApplication {
  reference: string;
  status: ApplicationStatus;
  currentStage: JourneyStage;
  schoolName: string;
  courseName: string;
}

export interface SupportAnswer {
  executionId: string | null;
  outcome: SupportOutcome;
  unavailableReason:
    "disabled" | "paused" | "not_implemented" | "cancelled" | null;
  /** Without the owner: a staff name is not for anonymous visitors. */
  articles: Omit<KnowledgeMatch, "ownerName">[];
  application: SupportApplication | null;
  /** Why no application is shown, when one was asked for. Never says "someone else's". */
  applicationNote: "not_found" | "sign_in_required" | null;
  humanReview: Exclude<HumanReviewReason, "application_status">[];
  /** The visitor may send the question to staff (needs an account). */
  canSendToTeam: boolean;
}

const knowledge = new KnowledgeService();
const applications = new ApplicationService();

export class SupportAgentService {
  async answer(actor: Actor, input: unknown): Promise<SupportAnswer> {
    const q = parseOrFail(inputSchema, input, "Invalid question.");
    const signedIn = actor.kind === "user";
    const review = humanReviewReasons({ goals: q.question }).filter(
      (r): r is Exclude<HumanReviewReason, "application_status"> =>
        r !== "application_status",
    );

    const taken = await beginTask({
      agentKey: AGENT_KEY,
      runtimeLabel: "web app, in-process (website text only)",
      description: "Answer a support question",
      intendedOutcome:
        "An answer from verified articles or the asker's own application, or a hand-off to a person",
      inputSummary: `question length ${q.question.length}, application ${q.applicationId ? "named" : "not named"}, flags ${review.join(",") || "none"}`,
      firstStep: "Reading the question",
    });
    const base = {
      articles: [],
      application: null,
      applicationNote: null,
      humanReview: review,
      canSendToTeam: signedIn,
    } satisfies Partial<SupportAnswer>;
    if (!taken.ok) {
      return {
        ...base,
        executionId: null,
        outcome: "unavailable",
        unavailableReason: taken.reason,
      };
    }
    const { executionId } = taken;

    try {
      const articles = await executions.runTool(
        runtime,
        executionId,
        {
          toolKey: "knowledge.search",
          integration: "knowledge-base",
          summary: "Search verified public articles",
        },
        () => knowledge.search(q.question),
      );

      let application: SupportApplication | null = null;
      let applicationNote: SupportAnswer["applicationNote"] = null;
      if (q.applicationId) {
        if (!signedIn) {
          applicationNote = "sign_in_required";
        } else {
          try {
            application = await executions.runTool(
              runtime,
              executionId,
              {
                toolKey: "application.read",
                integration: "catalogue",
                summary: "Read the asker's own application status",
              },
              async () => {
                // The application service applies its own access rules.
                const a = await applications.getById(actor, q.applicationId!);
                return {
                  reference: a.reference,
                  status: a.status,
                  currentStage: a.currentStage,
                  schoolName: a.school.name,
                  courseName: a.course.name,
                };
              },
            );
          } catch (error) {
            // Missing and not-yours look identical, on purpose.
            if (
              error instanceof AppError &&
              (error.code === "not_found" || error.code === "forbidden")
            ) {
              applicationNote = "not_found";
            } else {
              throw error;
            }
          }
        }
      }

      const answered = articles.length > 0 || application !== null;
      const outcome: SupportOutcome =
        answered && review.length === 0 ? "answered" : "needs_person";
      await executions.succeed(runtime, executionId, {
        outputSummary: `${outcome}: ${articles.length} articles, application ${application ? "shown" : "not shown"}.`,
      });
      return {
        ...base,
        executionId,
        outcome,
        unavailableReason: null,
        articles: articles.map(({ ownerName: _owner, ...rest }) => rest),
        application,
        applicationNote,
      };
    } catch (error) {
      await executions
        .fail(runtime, executionId, {
          error:
            `The support agent could not finish: ${error instanceof Error ? error.message : "unknown error"}`.slice(
              0,
              900,
            ),
        })
        .catch(() => undefined);
      throw error;
    }
  }
}
