import { describe, expect, it } from "vitest";

import { APPROVAL_PHRASE } from "../../scripts/catalogue-import-guard";
import {
  catalogueLoadDecision,
  deployLoadArgs,
  redactForBuildLog,
} from "../../scripts/catalogue-deploy-lib";

const FILE_SHA = "a".repeat(64);
const env = (over: Record<string, string | undefined> = {}) => ({
  CATALOGUE_LOAD_APPROVAL: APPROVAL_PHRASE,
  CATALOGUE_LOAD_SHA256: FILE_SHA,
  ...over,
});

describe("catalogueLoadDecision", () => {
  it("runs only when the exact words AND the file's sha256 are given", () => {
    expect(catalogueLoadDecision(env(), FILE_SHA)).toEqual({ run: true });
  });

  it("skips quietly, naming no value, when neither variable is set", () => {
    const d = catalogueLoadDecision(
      { CATALOGUE_LOAD_APPROVAL: undefined, CATALOGUE_LOAD_SHA256: undefined },
      FILE_SHA,
    );
    expect(d).toMatchObject({ run: false });
    expect((d as { reason: string }).reason).toMatch(/not requested/i);
  });

  it.each([
    [
      "no approval",
      { CATALOGUE_LOAD_APPROVAL: undefined },
      /CATALOGUE_LOAD_APPROVAL/,
    ],
    [
      "blank approval",
      { CATALOGUE_LOAD_APPROVAL: "  " },
      /CATALOGUE_LOAD_APPROVAL/,
    ],
    [
      "lower-case words",
      { CATALOGUE_LOAD_APPROVAL: "approve catalogue load" },
      /exact words/,
    ],
    [
      "a full stop",
      { CATALOGUE_LOAD_APPROVAL: `${APPROVAL_PHRASE}.` },
      /exact words/,
    ],
    [
      "a leading space",
      { CATALOGUE_LOAD_APPROVAL: ` ${APPROVAL_PHRASE}` },
      /exact words/,
    ],
    [
      "no sha256",
      { CATALOGUE_LOAD_SHA256: undefined },
      /CATALOGUE_LOAD_SHA256/,
    ],
    ["a short sha256", { CATALOGUE_LOAD_SHA256: "abc" }, /64/],
    [
      "an upper-case sha256",
      { CATALOGUE_LOAD_SHA256: FILE_SHA.toUpperCase() },
      /64/,
    ],
    [
      "a different sha256",
      { CATALOGUE_LOAD_SHA256: "b".repeat(64) },
      /does not match/,
    ],
  ])("skips (never throws) on %s", (_name, over, reason) => {
    const d = catalogueLoadDecision(env(over), FILE_SHA);
    expect(d.run).toBe(false);
    expect((d as { reason: string }).reason).toMatch(reason);
  });

  it("skips when the data file is missing", () => {
    const d = catalogueLoadDecision(env(), null);
    expect(d).toMatchObject({ run: false });
    expect((d as { reason: string }).reason).toMatch(/data file/i);
  });

  it("a skip reason never repeats the approval words or the variable values", () => {
    const d = catalogueLoadDecision(
      env({ CATALOGUE_LOAD_SHA256: "b".repeat(64) }),
      FILE_SHA,
    );
    const reason = (d as { reason: string }).reason;
    expect(reason).not.toContain(APPROVAL_PHRASE);
    expect(reason).not.toContain("b".repeat(64));
  });
});

describe("deployLoadArgs", () => {
  it("is the one production command: apply, publish, archive the demo schools, at least 10 rows", () => {
    expect(deployLoadArgs()).toEqual({
      apply: true,
      publish: true,
      archiveDemo: true,
      minPublished: 10,
    });
  });
});

describe("redactForBuildLog", () => {
  const url =
    "postgresql://owner:s3cr3tPass@ep-live-9.eu.aws.neon.tech/db?sslmode=require";
  it("removes the address, password, user and host from any line", () => {
    const out = redactForBuildLog(
      `connect failed for ${url} (host ep-live-9.eu.aws.neon.tech, password s3cr3tPass, user owner1)`,
      [url, "owner1"],
    );
    expect(out).not.toMatch(/s3cr3tPass|ep-live-9|neon\.tech|owner:/);
  });
  it("leaves other text alone", () => {
    expect(redactForBuildLog("Changes: (none)", [url])).toBe("Changes: (none)");
  });
});
