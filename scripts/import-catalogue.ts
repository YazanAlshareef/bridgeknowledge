/**
 * `pnpm db:import-catalogue`: load the merged school catalogue.
 *
 * DRY-RUN BY DEFAULT. Nothing is written unless `--apply` is given, and a dry
 * run prints exactly what an apply would insert, update and archive. Read
 * docs/catalogue/LOAD_RUNBOOK.md before pointing this at anything but a local
 * database.
 *
 *   pnpm db:import-catalogue --file data/catalogue/schools.merged.json
 *   pnpm db:import-catalogue --file ... --apply [--publish] [--archive-demo]
 */
import { readFileSync } from "node:fs";

import { systemActor } from "@/server/auth/context";
import { serverEnv } from "@/lib/env";
import { parseCatalogueFile } from "@/server/domain/catalogue-import";
import {
  CatalogueImportService,
  type ImportReport,
} from "@/server/services/catalogue-import.service";

import {
  importProblem,
  loadPlanProblem,
  hostLabel,
  parseArgs,
} from "./catalogue-import-guard";

function print(report: ImportReport, host: string, approvalGiven: boolean) {
  const out: string[] = [];
  out.push(
    `MODE: ${report.mode}${report.mode === "DRY-RUN" ? " (nothing was written)" : ""}`,
  );
  out.push(`Database host: ${host}`);
  out.push(`Approval phrase given: ${approvalGiven ? "yes" : "no"}`);
  out.push(`File generated on: ${report.generatedOn ?? "unknown"}`);
  out.push("");
  out.push("Changes:");
  out.push(
    ...(report.lines.length ? report.lines.map((l) => `  ${l}`) : ["  (none)"]),
  );
  out.push("");
  out.push("Totals (created / updated / unchanged / archived / removed):");
  for (const [name, c] of Object.entries(report.counts)) {
    out.push(
      `  ${name.padEnd(15)} ${c.created} / ${c.updated} / ${c.unchanged} / ${c.archived} / ${c.removed}`,
    );
  }
  out.push(
    `Countries created: ${report.countriesCreated.length ? report.countriesCreated.join(", ") : "none"}`,
  );
  out.push(
    `Cities created: ${report.citiesCreated.length ? report.citiesCreated.join(", ") : "none"}`,
  );
  const d = report.demoArchived;
  out.push(
    `Demo archived: ${d.schools} schools, ${d.courses} courses, ${d.accommodations} accommodations`,
  );
  out.push("");
  out.push(`Skipped (${report.skipped.length}):`);
  for (const s of report.skipped) out.push(`  ${s.slug}: ${s.reason}`);
  out.push(
    `Schools from an earlier import that this file no longer lists (left untouched): ${report.untouchedSchools.length ? report.untouchedSchools.join(", ") : "none"}`,
  );
  out.push(`Warnings (${report.warnings.length}):`);
  for (const w of report.warnings) out.push(`  ${w}`);
  process.stdout.write(`${out.join("\n")}\n`);
}

async function main(): Promise<number> {
  const parsedArgs = parseArgs(process.argv.slice(2));
  if ("problem" in parsedArgs) {
    console.error(parsedArgs.problem);
    return 2;
  }
  const { args } = parsedArgs;

  const databaseUrl = serverEnv().DATABASE_URL;
  const problem = importProblem(databaseUrl, args, process.env);
  if (problem) {
    console.error(problem);
    return 1;
  }

  let json: unknown;
  try {
    json = JSON.parse(readFileSync(args.file, "utf8"));
  } catch (error) {
    console.error(
      `Cannot read ${args.file} as JSON: ${error instanceof Error ? error.message : "unknown error"}`,
    );
    return 1;
  }

  const parsed = parseCatalogueFile(json);
  if (parsed.fileProblems.length || parsed.invalid.length) {
    console.error("The catalogue file has problems. Nothing was written.");
    for (const p of parsed.fileProblems) console.error(`  file: ${p}`);
    for (const row of parsed.invalid) {
      console.error(`  ${row.slug}:`);
      for (const p of row.problems) console.error(`    - ${p}`);
    }
    return 1;
  }

  const planProblem = loadPlanProblem(args, parsed.rows.length);
  if (planProblem) {
    console.error(planProblem);
    return 1;
  }

  const report = await new CatalogueImportService().run(
    systemActor("catalogue-import"),
    parsed,
    {
      apply: args.apply,
      publish: args.publish,
      archiveDemo: args.archiveDemo,
    },
  );
  print(
    report,
    hostLabel(new URL(databaseUrl).hostname),
    args.approval !== null,
  );
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    // Never print the error object whole: a driver error can echo the address.
    console.error(
      "Import failed and was rolled back:",
      error instanceof Error ? error.message : "unknown error",
    );
    process.exit(1);
  });
