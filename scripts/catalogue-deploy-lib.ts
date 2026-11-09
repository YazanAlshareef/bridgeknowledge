/**
 * The pure rules for loading the catalogue during a Vercel PRODUCTION deploy
 * (D-0067). No I/O and no `process` access: every rule is unit-tested here.
 *
 * The owner asks for a load by setting two Vercel variables, nothing else:
 *   CATALOGUE_LOAD_APPROVAL  exactly "APPROVE CATALOGUE LOAD"
 *   CATALOGUE_LOAD_SHA256    the sha256 of data/catalogue/schools.merged.json
 *                            in the commit being deployed
 * Anything missing or different means "skip": the build carries on and is
 * never failed for want of a variable.
 */
import { APPROVAL_PHRASE, type ImportArgs } from "./catalogue-import-guard";
import { scrubSecrets } from "./catalogue-load-lib";

export type LoadDecision = { run: true } | { run: false; reason: string };

const SHA256 = /^[0-9a-f]{64}$/;

/**
 * Whether this deploy loads the catalogue. `fileSha256` is the sha256 of the
 * data file in the deployed commit, or null when there is no such file.
 * Reasons name the variables, never their values.
 */
export function catalogueLoadDecision(
  env: Record<string, string | undefined>,
  fileSha256: string | null,
): LoadDecision {
  const approval = env.CATALOGUE_LOAD_APPROVAL;
  const sha = env.CATALOGUE_LOAD_SHA256;
  const blank = (v: string | undefined) => v === undefined || v.trim() === "";

  if (blank(approval) && blank(sha)) {
    return { run: false, reason: "not requested" };
  }
  if (blank(approval)) {
    return { run: false, reason: "CATALOGUE_LOAD_APPROVAL is not set" };
  }
  if (approval !== APPROVAL_PHRASE) {
    return {
      run: false,
      reason:
        "CATALOGUE_LOAD_APPROVAL is not the exact words (same capitals, nothing before or after)",
    };
  }
  if (blank(sha)) {
    return { run: false, reason: "CATALOGUE_LOAD_SHA256 is not set" };
  }
  if (!SHA256.test(sha!)) {
    return {
      run: false,
      reason:
        "CATALOGUE_LOAD_SHA256 is not 64 lower-case hexadecimal characters",
    };
  }
  if (fileSha256 === null) {
    return {
      run: false,
      reason: "the data file is not in this deployed commit",
    };
  }
  if (sha !== fileSha256) {
    return {
      run: false,
      reason:
        "CATALOGUE_LOAD_SHA256 does not match the data file in this deployed commit",
    };
  }
  return { run: true };
}

/** The one command the deploy runs, exactly as the runbook shows it. */
export function deployLoadArgs(): Pick<
  ImportArgs,
  "apply" | "publish" | "archiveDemo" | "minPublished"
> {
  return { apply: true, publish: true, archiveDemo: true, minPublished: 10 };
}

/**
 * A line for the build log with every secret removed: the full address, its
 * password, user and host (raw and URL-decoded). Same scrubbing as the
 * importer log of the GitHub workflow.
 */
export function redactForBuildLog(
  text: string,
  secrets: readonly (string | undefined)[],
): string {
  return scrubSecrets(text, secrets);
}
