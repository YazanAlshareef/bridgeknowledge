/**
 * The version of the privacy notice and the terms a person agreed to.
 *
 * An ISO date: the day the documents last changed. It is stored beside the
 * time of acceptance (`users.terms_version`) so "which words did this person
 * accept?" has an answer after the words change. Change it in the same pull
 * request that changes `src/components/legal/legal-copy.ts`.
 */
export const LEGAL_VERSION = "2026-10-10";
