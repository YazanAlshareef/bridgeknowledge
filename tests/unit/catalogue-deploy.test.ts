import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { APPROVAL_PHRASE } from "../../scripts/catalogue-import-guard";
import {
  runCatalogueDeployLoad,
  type DeployLoadDeps,
} from "../../scripts/catalogue-deploy";

import type { ImportReport } from "@/server/services/catalogue-import.service";

const URL_SECRET =
  "postgresql://owner:s3cr3tPass@ep-live-9.eu.aws.neon.tech/db?sslmode=require";

/** A ready row for the importer's own parser (enough fields to be "ready"). */
function row(i: number) {
  return {
    slug: `deploy-school-${i}`,
    name: `Deploy School ${i}`,
    loadStatus: "ready",
    country: "ie",
    city: "Dublin",
    citySlug: "dublin",
    summaryEn: "A school.",
    websiteUrl: `https://school${i}.example/`,
    sourceUrls: [`https://school${i}.example/`],
    checkedOn: "2026-11-01",
    confidence: { identity: "VERIFIED" },
    courses: [
      {
        title: "General English (20 hours per week)",
        courseType: "general_english",
        hoursPerWeek: 20,
        minWeeks: 1,
        priceAmountMinor: 29500,
        currency: "EUR",
        priceUnit: "per_week",
        priceIsFrom: false,
        sourceUrl: `https://school${i}.example/fees/`,
        checkedOn: "2026-11-01",
      },
    ],
  };
}

const fileOf = (n: number) =>
  Buffer.from(
    JSON.stringify({
      version: 1,
      generatedOn: "2026-11-01",
      status: "x",
      cities: [],
      schools: Array.from({ length: n }, (_, i) => row(i)),
    }),
  );
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

const report = (over: Partial<ImportReport> = {}): ImportReport => ({
  mode: "APPLIED",
  generatedOn: "2026-11-01",
  counts: {
    schools: { created: 12, updated: 0, unchanged: 0, archived: 0, removed: 0 },
  } as ImportReport["counts"],
  countriesCreated: [],
  citiesCreated: [],
  untouchedSchools: [],
  demoArchived: { schools: 20, courses: 60, accommodations: 3 },
  skipped: [],
  warnings: [],
  lines: ["CREATE school deploy-school-0 (published)"],
  ...over,
});

function setup(
  over: {
    file?: Buffer | null;
    env?: Record<string, string | undefined>;
    importer?: DeployLoadDeps["importer"];
    postcheck?: DeployLoadDeps["postcheck"];
    recorded?: DeployLoadDeps["missingMigrations"];
  } = {},
) {
  const file = over.file === undefined ? fileOf(12) : over.file;
  const calls: string[] = [];
  const logs: string[] = [];
  const close = vi.fn(async () => {
    calls.push("close");
  });
  const deps: DeployLoadDeps = {
    readFile: () => file,
    open: () => {
      calls.push("open");
      return { database: {} as never, close };
    },
    missingMigrations: over.recorded ?? (async () => []),
    importer:
      over.importer ??
      (async () => {
        calls.push("import");
        return report();
      }),
    postcheck:
      over.postcheck ??
      (async () => {
        calls.push("postcheck");
        return {
          violations: [],
          warnings: [],
          summary: ["Published schools: 12"],
        };
      }),
    log: (line) => logs.push(line),
  };
  const env = over.env ?? {
    CATALOGUE_LOAD_APPROVAL: APPROVAL_PHRASE,
    CATALOGUE_LOAD_SHA256: file ? sha(file) : "0".repeat(64),
    DATABASE_URL: URL_SECRET,
  };
  return { deps, env, calls, logs, close };
}

const run = (s: ReturnType<typeof setup>) =>
  runCatalogueDeployLoad({ url: URL_SECRET, env: s.env, deps: s.deps });

describe("runCatalogueDeployLoad: skipping", () => {
  it("does nothing, opens no connection and logs one line when nothing was requested", async () => {
    const s = setup({ env: { DATABASE_URL: URL_SECRET } });
    await expect(run(s)).resolves.toEqual({ ran: false });
    expect(s.calls).toEqual([]);
    expect(s.logs).toEqual(["catalogue load skipped (not requested)"]);
  });

  it.each([
    ["wrong words", { CATALOGUE_LOAD_APPROVAL: "approve catalogue load" }],
    ["no sha256", { CATALOGUE_LOAD_SHA256: undefined }],
    ["a different sha256", { CATALOGUE_LOAD_SHA256: "f".repeat(64) }],
  ])("skips and never throws on %s", async (_n, over) => {
    const base = setup();
    const s = setup({ env: { ...base.env, ...over } });
    await expect(run(s)).resolves.toEqual({ ran: false });
    expect(s.calls).toEqual([]);
    expect(s.logs).toHaveLength(1);
    expect(s.logs[0]).toMatch(/^catalogue load skipped \(/);
    expect(s.logs[0]).not.toContain("s3cr3tPass");
  });

  it("skips when the data file is not in the deployed commit", async () => {
    const s = setup({ file: null });
    await expect(run(s)).resolves.toEqual({ ran: false });
    expect(s.logs[0]).toMatch(/data file/);
  });
});

describe("runCatalogueDeployLoad: loading", () => {
  it("imports (apply, publish, archive demo) then runs the read-only post-check, then closes", async () => {
    const importer = vi.fn(async () => report());
    const postcheck = vi.fn(async () => ({
      violations: [],
      warnings: ["a warning"],
      summary: ["Published schools: 12"],
    }));
    const s = setup({ importer, postcheck });
    await expect(run(s)).resolves.toEqual({ ran: true });
    expect(importer).toHaveBeenCalledTimes(1);
    // the post-check is told how many schools the file publishes
    expect(postcheck).toHaveBeenCalledWith(expect.anything(), 12);
    expect(s.calls).toEqual(["open", "close"]);
    const text = s.logs.join("\n");
    expect(text).toMatch(/MODE: APPLIED/);
    expect(text).toMatch(/Published schools: 12/);
    expect(text).toMatch(/Post-check clean/);
    expect(text).toMatch(/a warning/);
  });

  it("a second deploy with the same variables prints 'Changes: (none)'", async () => {
    const s = setup({ importer: async () => report({ lines: [] }) });
    await run(s);
    expect(s.logs.join("\n")).toMatch(/Changes:\n {2}\(none\)/);
  });

  it("the log never contains a host, address or approval words", async () => {
    const s = setup();
    await run(s);
    const text = s.logs.join("\n");
    expect(text).not.toMatch(/neon|s3cr3tPass|ep-live|postgres(ql)?:\/\//i);
    expect(text).not.toContain(APPROVAL_PHRASE);
  });
});

describe("runCatalogueDeployLoad: failing the build", () => {
  it("refuses, before any write, when a migration the load needs is not recorded", async () => {
    const importer = vi.fn(async () => report());
    const s = setup({
      importer,
      recorded: async () => ["0025_enrolment_fee_published"],
    });
    await expect(run(s)).rejects.toThrow(/0025_enrolment_fee_published/);
    expect(importer).not.toHaveBeenCalled();
    expect(s.close).toHaveBeenCalled();
  });

  it("refuses a file with fewer than 10 ready rows (--min-published), writing nothing", async () => {
    const importer = vi.fn(async () => report());
    const s = setup({ file: fileOf(3), importer });
    await expect(run(s)).rejects.toThrow(/at least 10/);
    expect(importer).not.toHaveBeenCalled();
  });

  it("refuses an invalid catalogue file, writing nothing", async () => {
    const bad = Buffer.from(JSON.stringify({ version: 99, schools: [] }));
    const importer = vi.fn(async () => report());
    const s = setup({ file: bad, importer });
    await expect(run(s)).rejects.toThrow(/problems/);
    expect(importer).not.toHaveBeenCalled();
    expect(s.close).toHaveBeenCalled();
  });

  it("an importer failure fails the build and says nothing was kept", async () => {
    const s = setup({
      importer: async () => {
        throw new Error(`insert failed near ${URL_SECRET}`);
      },
    });
    const error = await run(s).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/rolled back/i);
    expect((error as Error).message).not.toMatch(/s3cr3tPass|ep-live|neon/);
    expect(s.close).toHaveBeenCalled();
  });

  it("a post-check violation fails the build loudly: the data is already live", async () => {
    const s = setup({
      postcheck: async () => ({
        violations: ["2 demo school(s) are still published: a, b"],
        warnings: [],
        summary: ["Published schools: 12"],
      }),
    });
    const error = (await run(s).catch((e: Error) => e)) as Error;
    expect(error.message).toMatch(/already live/i);
    expect(error.message).toMatch(/Rollback/);
    expect(s.logs.join("\n")).toMatch(/demo school\(s\) are still published/);
    expect(s.close).toHaveBeenCalled();
  });
});
