/**
 * The importer's printed summary, shared by `pnpm db:import-catalogue` and the
 * Vercel deploy load. Pure: returns the lines. `host` and `approvalGiven` are
 * printed only when given (the deploy log never names a host).
 */
import type { ImportReport } from "@/server/services/catalogue-import.service";

export function formatImportReport(
  report: ImportReport,
  options: { host?: string; approvalGiven?: boolean } = {},
): string[] {
  const out: string[] = [];
  out.push(
    `MODE: ${report.mode}${report.mode === "DRY-RUN" ? " (nothing was written)" : ""}`,
  );
  if (options.host !== undefined) out.push(`Database host: ${options.host}`);
  if (options.approvalGiven !== undefined) {
    out.push(`Approval phrase given: ${options.approvalGiven ? "yes" : "no"}`);
  }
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
  return out;
}
