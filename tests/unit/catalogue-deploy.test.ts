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
    loaded?: boolean;
    open?: DeployLoadDeps["open"];
    closeFails?: boolean;
  } = {},
) {
  const file = over.file === undefined ? fileOf(12) : over.file;
  const calls: string[] = [];
  const logs: string[] = [];
  const close = vi.fn(async () => {
    calls.push("close");
    if (over.closeFails) throw new Error(`close failed for ${URL_SECRET}`);
  });
  const deps: DeployLoadDeps = {
    readFile: () => file,
    open:
      over.open ??
      (() => {
        calls.push("open");
        return { database: {} as never, close };
      }),
    lock: async () => {
      calls.push("lock");
      return async () => {
        calls.push("unlock");
      };
    },
    alreadyLoaded: async () => {
      calls.push("check-loaded");
      return over.loaded ?? false;
    },
    missingMigrations:
      over.recorded ??
      (async () => {
        calls.push("migrations");
        return [];
      }),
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
    // the importer is given the file's sha256, to record it in the same transaction
    expect(importer).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      s.env.CATALOGUE_LOAD_SHA256,
    );
    // the post-check is told how many schools the file publishes
    expect(postcheck).toHaveBeenCalledWith(expect.anything(), 12);
    // one connection; the lock is taken first and released before it closes
    expect(s.calls).toEqual([
      "open",
      "lock",
      "migrations",
      "check-loaded",
      "unlock",
      "close",
    ]);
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

  it("keeps a long driver message short (a failed insert echoes its whole SQL)", async () => {
    const s = setup({
      importer: async () => {
        throw new Error(`Failed query: ${"x".repeat(5000)}`);
      },
    });
    const error = (await run(s).catch((e: Error) => e)) as Error;
    expect(error.message.length).toBeLessThan(700);
    expect(error.message).toMatch(/rolled back/);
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

describe("runCatalogueDeployLoad: one-shot (D-0067)", () => {
  it("skips, writing nothing, when this exact file is already loaded", async () => {
    const importer = vi.fn(async () => report());
    const s = setup({ loaded: true, importer });
    await expect(run(s)).resolves.toEqual({ ran: false });
    expect(importer).not.toHaveBeenCalled();
    expect(s.logs[0]).toBe(
      "catalogue load skipped (this exact file is already loaded)",
    );
    expect(s.calls).toEqual([
      "open",
      "lock",
      "migrations",
      "check-loaded",
      "postcheck",
      "unlock",
      "close",
    ]);
  });

  it("on 'already loaded' it still runs the read-only post-check and prints it as WARNINGS only", async () => {
    const postcheck = vi.fn(async () => ({
      violations: [
        "2 school(s) are published but the file's ready rows are 12",
      ],
      warnings: ["a warning"],
      summary: ["Published schools: 10"],
    }));
    const s = setup({ loaded: true, postcheck });
    await expect(run(s)).resolves.toEqual({ ran: false });
    expect(postcheck).toHaveBeenCalledWith(expect.anything(), 12);
    const text = s.logs.join("\n");
    expect(text).toMatch(/warning: Published schools: 10/);
    expect(text).toMatch(/warning: VIOLATION: 2 school\(s\) are published/);
    expect(text).not.toMatch(/already live/);
  });

  it("a post-check that cannot run (or a file that cannot be read) never fails an 'already loaded' deploy", async () => {
    const broken = setup({
      loaded: true,
      postcheck: async () => {
        throw new Error(`down ${URL_SECRET}`);
      },
    });
    await expect(run(broken)).resolves.toEqual({ ran: false });
    const text = broken.logs.join("\n");
    expect(text).toMatch(/warning: post-check could not run/);
    expect(text).not.toMatch(/s3cr3tPass|ep-live-9|neon/);

    // The decision needs the file, so it is the file's content that is odd here.
    const odd = setup({ file: Buffer.from("{}"), loaded: true });
    await expect(run(odd)).resolves.toEqual({ ran: false });
  });

  it("checks the migrations BEFORE the record, with a friendly message, never a raw 'relation does not exist'", async () => {
    const s = setup({
      loaded: true,
      recorded: async () => ["0026_catalogue_loads"],
    });
    const error = (await run(s).catch((e: Error) => e)) as Error;
    expect(error.message).toMatch(/0026_catalogue_loads/);
    expect(error.message).toMatch(/Nothing was loaded/);
    expect(s.calls).not.toContain("check-loaded");
  });

  it("takes the deploy lock BEFORE looking at the record, so overlapping builds serialise", async () => {
    const s = setup();
    await run(s);
    expect(s.calls.indexOf("lock")).toBeLessThan(
      s.calls.indexOf("check-loaded"),
    );
    expect(s.calls.indexOf("check-loaded")).toBeLessThan(
      s.calls.indexOf("import"),
    );
  });

  it("releases the lock and closes even when the import fails or the file is refused", async () => {
    const failing = setup({
      importer: async () => {
        throw new Error("boom");
      },
    });
    await expect(run(failing)).rejects.toThrow();
    expect(failing.calls.slice(-2)).toEqual(["unlock", "close"]);

    const refused = setup({ file: fileOf(3) });
    await expect(run(refused)).rejects.toThrow();
    expect(refused.calls.slice(-2)).toEqual(["unlock", "close"]);
  });

  it("a skipped deploy (no variables) never opens a connection or takes the lock", async () => {
    const s = setup({ env: { DATABASE_URL: URL_SECRET } });
    await run(s);
    expect(s.calls).toEqual([]);
  });
});

describe("runCatalogueDeployLoad: a driver error is always redacted", () => {
  it("redacts an error thrown while opening the connection", async () => {
    const s = setup({
      open: () => {
        throw new Error(
          `connect ECONNREFUSED ${URL_SECRET} ep-live-9.eu.aws.neon.tech`,
        );
      },
    });
    const error = (await run(s).catch((e: Error) => e)) as Error;
    expect(error.message).toMatch(/ECONNREFUSED/);
    expect(error.message).not.toMatch(/s3cr3tPass|ep-live-9|neon|owner:/);
  });

  it("a failure while closing never hides the result or leaks the address", async () => {
    const ok = setup({ closeFails: true });
    await expect(run(ok)).resolves.toEqual({ ran: true });
    expect(ok.logs.join("\n")).not.toMatch(/s3cr3tPass|ep-live-9|neon/);

    const failed = setup({
      closeFails: true,
      importer: async () => {
        throw new Error("boom");
      },
    });
    const error = (await run(failed).catch((e: Error) => e)) as Error;
    expect(error.message).toMatch(/boom/);
    expect(error.message).not.toMatch(/s3cr3tPass|ep-live-9|neon/);
  });
});
