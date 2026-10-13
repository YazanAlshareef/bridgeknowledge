import { z } from "zod";

import type { Actor } from "@/server/auth/context";
import {
  VISA_KEY_PREFIX,
  visaNotice,
  visaOutcome,
  visaReviewReasons,
  type VisaOutcome,
  type VisaReviewReason,
} from "@/server/domain/visa-guidance";

import { parseOrFail } from "./ai-agent-shared";
import { beginTask, executions, runtimeActor } from "./ai-agent-inprocess";
import { KnowledgeService, type KnowledgeMatch } from "./knowledge.service";

/**
 * The Visa Guidance agent, website text channel only (D-0049).
 *
 * It answers only from VERIFIED, PUBLIC knowledge articles whose key starts
 * with `visa-` AND that cite an official source page. No such article means it
 * says so; it never fills the gap from a model or from memory. A refusal, an
 * enforcement matter or a request for legal advice is handed to a person with
 * no article shown. Every answer carries the "general information" notice.
 *
 * The question is read, answered from and dropped: the execution records only
 * its length and which flags were raised.
 */

const AGENT_KEY = "visa";
const runtime = runtimeActor(AGENT_KEY);

const inputSchema = z
  .object({
    question: z.string().trim().min(3).max(1000),
    locale: z.enum(["en", "ar"]).default("en"),
  })
  .strict();

export interface VisaAnswer {
  executionId: string | null;
  outcome: VisaOutcome | "unavailable";
  unavailableReason:
    "disabled" | "paused" | "not_implemented" | "cancelled" | null;
  /** Each has a source page. The owner's name is not for visitors. */
  articles: Omit<KnowledgeMatch, "ownerName">[];
  reasons: VisaReviewReason[];
  /** The "general information, not legal advice" notice, in the asked language. */
  notice: string;
}

const knowledge = new KnowledgeService();

export class VisaGuidanceService {
  async answer(_actor: Actor, input: unknown): Promise<VisaAnswer> {
    const q = parseOrFail(inputSchema, input, "Invalid question.");
    const reasons = visaReviewReasons(q.question);
    // Without a shown source the notice must not say "linked below".
    const notice = visaNotice(q.locale, false);

    const taken = await beginTask({
      agentKey: AGENT_KEY,
      runtimeLabel: "web app, in-process (website text only)",
      description: "Answer a visa question from verified official sources",
      intendedOutcome:
        "A verified, sourced article, or a statement that none exists, or a hand-off to a person",
      inputSummary: `question length ${q.question.length}, flags ${reasons.join(",") || "none"}`,
      firstStep: "Reading the question",
    });
    const base = {
      articles: [],
      reasons,
      notice,
    } satisfies Partial<VisaAnswer>;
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
      // A person must answer these; no general article is shown for them.
      const articles =
        reasons.length > 0
          ? []
          : await executions.runTool(
              runtime,
              executionId,
              {
                toolKey: "knowledge.search",
                integration: "knowledge-base",
                summary: "Search verified, sourced visa articles",
              },
              () =>
                knowledge.search(q.question, 3, {
                  keyPrefix: VISA_KEY_PREFIX,
                  requireSource: true,
                  locale: q.locale,
                }),
            );
      const outcome = visaOutcome(articles.length, reasons);
      await executions.succeed(runtime, executionId, {
        outputSummary: `${outcome}: ${articles.length} articles.`,
      });
      return {
        ...base,
        executionId,
        outcome,
        unavailableReason: null,
        notice: visaNotice(q.locale, articles.length > 0),
        articles: articles.map(({ ownerName: _owner, ...rest }) => rest),
      };
    } catch (error) {
      await executions
        .fail(runtime, executionId, {
          error:
            `The visa guidance agent could not finish: ${error instanceof Error ? error.message : "unknown error"}`.slice(
              0,
              900,
            ),
        })
        .catch(() => undefined);
      throw error;
    }
  }
}
