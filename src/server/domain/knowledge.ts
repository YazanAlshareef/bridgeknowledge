/**
 * The knowledge base's pure rules (D-0038): the vocabularies, how a question is
 * turned into search terms, and how an article is scored against them. No
 * database, no model.
 *
 * The base holds what the business has decided is true, with who owns it and
 * where it came from. An AI suggestion can be written down but can never be
 * verified by an AI: verification needs a person (a CHECK in the database).
 */

export const KNOWLEDGE_KINDS = ["process", "policy", "faq"] as const;
export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number];

export const KNOWLEDGE_STATUSES = ["draft", "verified", "retired"] as const;
export type KnowledgeStatus = (typeof KNOWLEDGE_STATUSES)[number];

/** Who wrote it. An `ai_suggestion` is never an authoritative record. */
export const KNOWLEDGE_ORIGINS = ["human", "ai_suggestion"] as const;
export type KnowledgeOrigin = (typeof KNOWLEDGE_ORIGINS)[number];

/**
 * Who may be shown it. `internal` articles (procedures for staff) are never
 * handed to a customer by an agent, however well they match.
 */
export const KNOWLEDGE_AUDIENCES = ["public", "internal"] as const;
export type KnowledgeAudience = (typeof KNOWLEDGE_AUDIENCES)[number];

export const KNOWLEDGE_LIMITS = {
  key: 80,
  title: 200,
  body: 8000,
  owner: 120,
  source: 300,
} as const;

const STOP_WORDS = new Set([
  // English
  "the",
  "and",
  "for",
  "are",
  "was",
  "how",
  "what",
  "when",
  "where",
  "who",
  "why",
  "can",
  "does",
  "did",
  "have",
  "has",
  "with",
  "from",
  "that",
  "this",
  "your",
  "you",
  "about",
  "into",
  "will",
  "would",
  "could",
  "should",
  "there",
  "their",
  "they",
  "them",
  "its",
  "not",
  "but",
  "any",
  "all",
  "get",
  "need",
  // Arabic
  "من",
  "في",
  "على",
  "الى",
  "إلى",
  "عن",
  "هل",
  "كيف",
  "وش",
  "ايش",
  "إيش",
  "متى",
  "وين",
  "ليش",
  "ما",
  "هذا",
  "هذي",
  "هذه",
  "ذلك",
  "انا",
  "أنا",
  "ابي",
  "أبي",
  "عندي",
  "مع",
  "او",
  "أو",
  "ثم",
  "كل",
]);

/** Lower-case words of three letters or more, without filler, no more than 12. */
export function searchTerms(question: string): string[] {
  const words = question
    .toLowerCase()
    .normalize("NFKC")
    // Arabic diacritics and tatweel carry no meaning for matching.
    .replace(/[ً-ٟـ]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
  return [...new Set(words)].slice(0, 12);
}

export interface Searchable {
  titleEn: string;
  titleAr: string | null;
  bodyEn: string;
  bodyAr: string | null;
}

const fold = (text: string | null) =>
  (text ?? "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[ً-ٟـ]/g, "");

/**
 * Title matches count three times a body match. A deliberately simple, explainable
 * score: no model decides what is relevant, so a wrong answer can be traced to
 * the words that produced it.
 */
export function scoreArticle(
  terms: readonly string[],
  article: Searchable,
): number {
  const title = fold(`${article.titleEn} ${article.titleAr ?? ""}`);
  const body = fold(`${article.bodyEn} ${article.bodyAr ?? ""}`);
  let score = 0;
  for (const term of terms) {
    if (title.includes(term)) score += 3;
    if (body.includes(term)) score += 1;
  }
  return score;
}

/** Enough matching to answer from, rather than to guess from. */
export const CONFIDENT_SCORE = 4;

/** The start of a body, cut at a word, for showing under a title. */
export function excerpt(body: string, max = 400): string {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > max * 0.6 ? space : max)}…`;
}

export const SUPPORT_CASE_STATUSES = [
  "open",
  "in_progress",
  "resolved",
  "closed",
] as const;
export type SupportCaseStatus = (typeof SUPPORT_CASE_STATUSES)[number];

const CASE_TRANSITIONS: Record<
  SupportCaseStatus,
  readonly SupportCaseStatus[]
> = {
  open: ["in_progress", "resolved", "closed"],
  in_progress: ["open", "resolved", "closed"],
  resolved: ["open", "closed"],
  closed: [],
};

export function canTransitionCase(
  from: SupportCaseStatus,
  to: SupportCaseStatus,
): boolean {
  return CASE_TRANSITIONS[from].includes(to);
}

export const SUPPORT_LIMITS = {
  message: 2000,
  subject: 120,
  note: 1000,
} as const;
