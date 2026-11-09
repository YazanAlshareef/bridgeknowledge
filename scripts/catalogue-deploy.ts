/**
 * Load the real school catalogue during a Vercel PRODUCTION deploy (D-0067).
 *
 * It runs from scripts/prepare-database.ts, after the migrations, and only
 * when the owner has set BOTH Vercel variables (scripts/catalogue-deploy-lib.ts).
 * Otherwise it logs one line and the build carries on.
 *
 * When it runs: the importer applies the file in ONE transaction (all or
 * nothing), then a read-only post-check reads the result back. An importer
 * failure fails the build (the transaction is rolled back, the last working
 * deployment stays live). A post-check problem fails the build too, loudly:
 * by then the transaction is committed, so the data is already live.
 *
 * Every line of the build log goes through the same scrubbing as the GitHub
 * workflow's importer log: no address, password, user or host.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { systemActor } from "@/server/auth/context";
import type { Database } from "@/server/db/client";
import { parseCatalogueFile } from "@/server/domain/catalogue-import";
import * as schema from "@/server/db/schema";
import { CatalogueImportService } from "@/server/services/catalogue-import.service";
import type { ImportReport } from "@/server/services/catalogue-import.service";

import { acquireDeployLock, releaseDeployLock } from "./database-setup";
import { loadPlanProblem } from "./catalogue-import-guard";
import {
  catalogueLoadDecision,
  deployLoadArgs,
  redactForBuildLog,
} from "./catalogue-deploy-lib";
import { missingMigrations, type JournalEntry } from "./catalogue-load-lib";
import { collectPostcheckFacts, type Rows } from "./catalogue-postcheck-facts";
import {
  evaluatePostcheck,
  type PostcheckResult,
} from "./catalogue-postcheck-rules";
import { formatImportReport } from "./catalogue-report";

const DATA_FILE = "data/catalogue/schools.merged.json";

/** Everything with side effects, so the rules above are tested with fakes. */
export interface DeployLoadDeps {
  /** The data file's bytes, or null when it is not there. */
  readFile(path: string): Buffer | null;
  open(url: string): { database: Database; close(): Promise<void> };
  /**
   * Take the deploy lock (the one the migrations use), so two overlapping
   * production builds serialise. Resolves to its release.
   */
  lock(database: Database): Promise<() => Promise<void>>;
  /** Whether this exact file (by sha256) was already loaded: the load is one-shot. */
  alreadyLoaded(database: Database, fileSha256: string): Promise<boolean>;
  /** Required migrations (0024 to 0026) not recorded in the database. */
  missingMigrations(database: Database): Promise<string[]>;
  /**
   * Apply the file in one transaction, recording `fileSha256` in
   * `catalogue_loads` in that same transaction.
   */
  importer(
    database: Database,
    parsed: ReturnType<typeof parseCatalogueFile>,
    fileSha256: string,
  ): Promise<ImportReport>;
  /** Read-only: a read-only transaction, SELECT only. */
  postcheck(
    database: Database,
    expectedPublished: number,
  ): Promise<PostcheckResult>;
  log(line: string): void;
}

const realDeps: DeployLoadDeps = {
  readFile(path) {
    try {
      return readFileSync(path);
    } catch {
      return null;
    }
  },
  open(url) {
    const client = postgres(url, { max: 1, onnotice: () => {} });
    return {
      database: drizzle(client, { schema }) as unknown as Database,
      close: () => client.end(),
    };
  },
  async lock(database) {
    await acquireDeployLock(database as never, 10 * 60 * 1000);
    return () => releaseDeployLock(database as never);
  },
  async alreadyLoaded(database, fileSha256) {
    const rows = (await database.execute(
      sql`select 1 as one from catalogue_loads where file_sha256 = ${fileSha256} limit 1`,
    )) as unknown as Rows;
    return rows.length > 0;
  },
  async missingMigrations(database) {
    const journal = (
      JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8")) as {
        entries: JournalEntry[];
      }
    ).entries;
    const rows = (await database.execute(
      sql`select created_at from drizzle.__drizzle_migrations`,
    )) as unknown as Rows;
    return missingMigrations(
      journal,
      rows.map((r) => r.created_at as number | string),
    );
  },
  importer(database, parsed, fileSha256) {
    const { apply, publish, archiveDemo } = deployLoadArgs();
    return new CatalogueImportService().run(
      systemActor("catalogue-deploy-load"),
      parsed,
      {
        apply,
        publish,
        archiveDemo,
        // Inside the import's transaction: the record exists iff the data does.
        afterApplied: async (tx, report) => {
          await tx.execute(
            sql`insert into catalogue_loads (file_sha256, published_count, archived_demo_count)
                values (${fileSha256}, ${parsed.rows.length}, ${report.demoArchived.schools})`,
          );
        },
      },
      database,
    );
  },
  postcheck(database, expectedPublished) {
    return database.transaction(async (tx) => {
      await tx.execute(sql`set transaction read only`);
      const facts = await collectPostcheckFacts(
        async (q) => (await tx.execute(q)) as unknown as Rows,
      );
      return evaluatePostcheck(facts, {
        expectDemoArchived: true,
        expectedPublished,
      });
    });
  },
  log: (line) => console.warn(line),
};

export async function runCatalogueDeployLoad({
  url,
  env,
  deps = realDeps,
}: {
  /** The address the migrations used (direct, not pooled when one exists). */
  url: string;
  env: Record<string, string | undefined>;
  deps?: DeployLoadDeps;
}): Promise<{ ran: boolean }> {
  const secrets = [
    url,
    env.DATABASE_URL,
    env.DATABASE_URL_UNPOOLED,
    env.POSTGRES_URL,
    env.POSTGRES_URL_NON_POOLING,
    env.POSTGRES_PRISMA_URL,
  ];
  const redact = (text: string) => redactForBuildLog(text, secrets);
  const log = (line: string) => {
    for (const part of line.split("\n")) deps.log(redact(part));
  };

  /**
   * After a skip, still look: print the read-only post-check as WARNINGS, never
   * a failure, so a red-then-green sequence cannot hide a violation. Anything
   * that goes wrong here is a warning too.
   */
  const warnIfNotAsLoaded = async (database: Database, file: Buffer) => {
    try {
      const parsed = parseCatalogueFile(JSON.parse(file.toString("utf8")));
      const result = await deps.postcheck(database, parsed.rows.length);
      for (const line of result.summary) log(`warning: ${line}`);
      for (const w of result.warnings) log(`warning: ${w}`);
      for (const v of result.violations) log(`warning: VIOLATION: ${v}`);
    } catch {
      log("warning: post-check could not run");
    }
  };

  const bytes = deps.readFile(DATA_FILE);
  const fileSha256 = bytes
    ? createHash("sha256").update(bytes).digest("hex")
    : null;
  const decision = catalogueLoadDecision(env, fileSha256);
  if (!decision.run) {
    log(`catalogue load skipped (${decision.reason})`);
    return { ran: false };
  }

  // From here on the owner asked for a load: anything wrong fails the build,
  // with a message that never carries an address. Opening the connection is
  // inside the try too, so a driver error is always redacted.
  let close: (() => Promise<void>) | undefined;
  let release: (() => Promise<void>) | undefined;
  try {
    const opened = deps.open(url);
    const database = opened.database;
    close = opened.close;

    // Overlapping production builds take turns; the second finds the record.
    release = await deps.lock(database);

    // The migrations first: if 0026 is missing, say so in words rather than
    // let the record check fail with "relation does not exist".
    const missing = await deps.missingMigrations(database);
    if (missing.length > 0) {
      throw new Error(
        `Migrations not recorded in this database: ${missing.join(", ")}. Nothing was loaded.`,
      );
    }

    if (await deps.alreadyLoaded(database, fileSha256!)) {
      log("catalogue load skipped (this exact file is already loaded)");
      await warnIfNotAsLoaded(database, bytes!);
      return { ran: false };
    }

    const parsed = parseCatalogueFile(JSON.parse(bytes!.toString("utf8")));
    if (parsed.fileProblems.length || parsed.invalid.length) {
      const details = [
        ...parsed.fileProblems.map((p) => `file: ${p}`),
        ...parsed.invalid.flatMap((r) =>
          r.problems.map((p) => `${r.slug}: ${p}`),
        ),
      ];
      throw new Error(
        `The catalogue file has problems. Nothing was written. ${details.slice(0, 10).join("; ")}`,
      );
    }
    const planProblem = loadPlanProblem(deployLoadArgs(), parsed.rows.length);
    if (planProblem) throw new Error(planProblem);

    log("catalogue load starting (one transaction: all or nothing)");
    let report: ImportReport;
    try {
      report = await deps.importer(database, parsed, fileSha256!);
    } catch (error) {
      throw new Error(
        `The catalogue import failed and was rolled back; nothing was kept: ${
          error instanceof Error ? error.message.slice(0, 400) : "unknown error"
        }`,
      );
    }
    log(formatImportReport(report).join("\n"));

    const result = await deps.postcheck(database, parsed.rows.length);
    log(result.summary.join("\n"));
    for (const w of result.warnings) log(`warning: ${w}`);
    if (result.violations.length > 0) {
      for (const v of result.violations) log(`VIOLATION: ${v}`);
      throw new Error(
        `The post-check found ${result.violations.length} problem(s) AFTER the load was committed: the data is already live. ` +
          "See docs/catalogue/LOAD_RUNBOOK.md, section Rollback.",
      );
    }
    log("Post-check clean: no violations.");
    return { ran: true };
  } catch (error) {
    // Scrub the message before it reaches the build log.
    throw new Error(
      redact(error instanceof Error ? error.message : "unknown error"),
    );
  } finally {
    // Never let a failure here hide the result or print a raw driver error.
    await release?.().catch(() => undefined);
    await close?.().catch(() => undefined);
  }
}
